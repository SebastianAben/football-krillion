# PB05 Spec: Daily Challenge, Casual Mode & Procedural Audio SFX

> Phase 1 closer. Depends on `PB02` (match flow UI), `PB03` (server-authoritative trivia API), `PB04` (stage + animation events).
> Skills applied: `ui-sound-design` (recipes, gain-to-0.001 rule, singleton context, gesture unlock), `game-development/game-audio` (category buses, priority hierarchy, layering attack/body/tail/sweetener), `progressive-web-app` (offline: zero audio assets).
> All UI copy is English. Strings in `code` are exact. Anything marked **PLACEHOLDER** needs the product owner's sign-off before launch.

### Verified repo facts this spec builds on (read 11 Dec 2026)

| Fact | Where |
| --- | --- |
| Daily pack is deterministic per UTC date: scheduled prompts first, then FNV-1a + Mulberry32 shuffle seeded `fk-daily-v1:{date}`. | `serverTriviaService.ts` `selectDailyPrompts` |
| **No single-play lock exists.** `createMatch` accepts any valid client `dailyDateUtc` (`input.dailyDateUtc ?? formatUtcDate(now)`), so a client can open tomorrow's pack (spoiler) or replay any day. | `serverTriviaService.ts` `createMatch` |
| O5 anti-spoiler is already enforced: `getPostMatchRareExamples("daily", …)` returns `{}`. | `serverTriviaService.ts` |
| `completeMatch` is idempotent (returns the stored summary on repeat calls) and computes `krillCoinsEarned` with `calculateKrillCoinsReward` for every mode, Daily included (base coins only outside Casual). | `serverTriviaService.ts`, `casualBonus.ts` |
| Casual prompt selection (`selectPoolPrompts`) keeps no history. The Winter Krillion theme gives festive prompts up to 3 slots. | `serverTriviaService.ts` |
| Wallet is `useState(300)` in the shell, incremented by `prev + krillCoinsEarned` on every completion, and **not persisted**. `PlayerSkinInventory.krillCoins` already exists in the local inventory repo (`football_krillion:skin_inventory:v1`). | `FootballKrillionShell.tsx`, `localSkinInventoryRepository.ts` |
| Mute already persists as `UserPreferences.isMuted` (`football_krillion:user_preferences:v1`), toggled by `handleToggleSound` from the top bar **and** `MatchMenuSheet`. | `userPreferencesRepository.ts`, shell |
| Sound hooks already exist: `MatchSoundEvent = lock_in · kickoff_whistle · tick · time_up · goal_{tier} · miss · full_time_whistle`, emitted only from `useMatchFlow`. | `useMatchFlow.ts` |
| Stage emits only `StageAnimationEvent.type = "impact" \| "complete"`. Boot contact exists only as `contactTimeMs` inside `backViewTimeline.ts`. | `stadiumStageController.ts` |
| `dailyResetAtIso` is computed once (`useState`) and never rolls over. | shell |
| Design system uses pixel sprites and glyphs (krill 12×12 icon), not emoji, in UI chrome. Emoji appear only in share text (`GOAL_OUTCOME_SHARE_SYMBOLS`). | `docs/design-system.md`, `shareResult.ts` |

---

## 1. Daily Challenge: complete flow

### 1.1 Date key, numbering, countdown (pure module `src/engine/daily/dailyClock.ts`)

```ts
export const DAILY_EPOCH_UTC = "2026-12-01"; // PLACEHOLDER: Daily #1 date, PO to confirm (open decision D3)
export function getUtcDateKey(nowMs: number): string;            // "YYYY-MM-DD" via toISOString().slice(0, 10)
export function diffUtcDays(fromKey: string, toKey: string): number; // Date.UTC arithmetic, never local time
export function getDailyNumber(dateKey: string): number;          // diffUtcDays(DAILY_EPOCH_UTC, dateKey) + 1, min 1
export function getNextUtcMidnightMs(nowMs: number): number;      // Date.UTC(y, m, d + 1)
export function formatCountdown(ms: number): string;              // "HH:MM:SS", clamps < 0 to "00:00:00" (max "24:00:00")
```

The shell replaces the one-shot `dailyResetAtIso` state with a `useUtcDayClock()` hook. It ticks once a second (aligned to `Date.now() % 1000`) and exposes `{ todayKey, msUntilReset }`. When `todayKey` changes (00:00 UTC passes with the tab open), the lobby re-derives Daily state, so a completed card rolls back to "not played" without a reload. The hook pauses on `visibilitychange: hidden` and resyncs on `visible`.

### 1.2 Server single-play guard (resolves PB02 O2 for Daily)

**Client identity.** `src/repositories/local/clientIdentity.ts` creates `crypto.randomUUID()` once and stores it at `football_krillion:client_id:v1` through `createSafeLocalStorage()`. It is sent as `clientId` in `POST /api/matches` for **every** mode (Daily lock + Casual anti-repeat). Validation: `/^[0-9a-f-]{36}$/i`, otherwise 400 `INVALID_CLIENT_ID`. It is **required** when `mode === "daily"` (400 `CLIENT_ID_REQUIRED`).

**Date.** The server ignores any date it did not derive: `dailyDateUtc = formatUtcDate(now())`. If the client sends a `dailyDateUtc` that differs, the server returns 409 `DAILY_DATE_ROLLED` with `{ todayUtc }`. The client refreshes the lobby clock, and nobody can open another day's pack. Note: `apiTriviaRepository.getDailyPack` is implemented as `POST /api/matches {mode:"daily"}`, so under this lock it **consumes the day's attempt**. It must never be called from the lobby or for previews; `createMatch` is the only Daily entry point.

**Error details.** `TriviaServiceError` gains an optional `details?: Readonly<Record<string, unknown>>`; `handleRouteError` (`src/server/trivia/http.ts`) serializes it as `error.details`, and `apiClient` exposes `{ status, code, details }` on its thrown error so the lobby can branch. Success stays `201` (current route).

**Lock at creation, not completion.** Packs are deterministic, so a completion-only lock would let a player start, read all 7 prompts, quit and restart with full knowledge. Rule:

| Server state for `(clientId, todayUtc)` | `POST /api/matches {mode:"daily"}` result |
| --- | --- |
| none | 201, creates the match, records the attempt `{ matchId, startedAtIso }` |
| attempt exists, `summary !== null` | 409 `DAILY_ALREADY_PLAYED`, body `{ summary }` (lets a fresh device or a cleared cache rebuild the "complete" card) |
| attempt exists, in progress | 409 `DAILY_IN_PROGRESS`, body `{ matchId }`. The client calls `POST /api/matches/{matchId}/resume` and continues at the server's current prompt. **Changed by the owner on 2026-12-24**; before that the client forfeited here. |

**Resume.** An interrupted Daily (tab closed, reload, crash) can be continued the same UTC day; the lobby button reads `Resume Daily`. The clock never stops: a prompt that is still open keeps its original deadline, a prompt whose deadline passed is booked as a miss, and after an answered prompt the next one starts with a normal preview. If all 7 prompts were played, the client only calls `/complete`. Resume is Daily only and needs the same device id. A tab that fell behind another tab (`PROMPT_ALREADY_ANSWERED`, `PROMPT_MISMATCH`) catches up the same way. `Quit Daily` still forfeits.

**Forfeit is a change to `completeMatch`** (today it summarizes only existing `results`): add `completeMatch(matchId, { forfeit: true })` that pads every unanswered prompt with a `miss` result (`timedOut: true`, 0 points) before building the summary, so `results.length === totalPrompts === 7` and the pip strip stays valid.

Quit during Daily uses the same forfeit: the Match menu confirm copy for Daily becomes `Quit today's Daily?` / `Your Daily ends here and unanswered prompts count as misses. You can't replay it today.` / `Keep playing` · `Quit Daily`. Casual keeps `This match won't be saved.`

**Store contract additions** (`ServerTriviaStore`, mirrored later in Drizzle as a unique index `(client_id, daily_date_utc)`):

```ts
getDailyAttempt(clientId: string, dailyDateUtc: string): { matchId: string } | null;
saveDailyAttempt(clientId: string, dailyDateUtc: string, matchId: string): void; // no-op if one exists (first write wins)
listRecentPromptIds(clientId: string, mode: "casual", matchCount: number): readonly string[]; // §2.1
```

`StoredServerMatch` gains `clientId: string | null`. `CreateServerMatchInput` / `CreateMatchInput` gain `clientId?: string`.

**Honesty note (put in code comment and handoff):** a local-storage `clientId` stops accidental and casual replays, not a determined cheater (clearing storage creates a new identity). Real enforcement arrives with accounts (PB10/PB11), keyed by `userId` with the same store method.

### 1.3 Local progress & streak (`src/engine/daily/dailyProgress.ts`, pure)

Storage key: **`football_krillion:daily_progress:v1`**. This deliberately deviates from the brief's `fk_daily_progress` to match the repo's `football_krillion:<name>:v1` convention. Accessed through a new `DailyProgressRepository` (`getProgress()`, `recordCompletion(entry)`) in `src/contracts/repositories.ts`, local adapter in `src/repositories/local/localDailyProgressRepository.ts`.

```ts
interface DailyEntry { dateUtc: string; matchId: string; totalScore: number; maxBaseScore: number;
  outcomes: readonly GoalOutcome[]; completedAtIso: string }            // outcomes.length === 7
interface DailyProgress { version: 1; currentStreak: number; bestStreak: number;
  lastCompletedDateUtc: string | null; entries: Readonly<Record<string, DailyEntry>> } // keep newest 30

applyDailyCompletion(p: DailyProgress, e: DailyEntry): DailyProgress
resolveStreakForDisplay(p: DailyProgress, todayKey: string): { current: number; best: number; alive: boolean }
```

Rules for `applyDailyCompletion`:
1. `e.dateUtc === p.lastCompletedDateUtc` → return `p` unchanged (idempotent, same day; same `matchId` or not).
2. `lastCompletedDateUtc === null` or `diffUtcDays(last, e.dateUtc) >= 2` → `currentStreak = 1`.
3. `diffUtcDays(last, e.dateUtc) === 1` → `currentStreak + 1`.
4. `diffUtcDays < 0` (clock skew, an older entry) → store the entry, leave the streak untouched.
5. `bestStreak = max(bestStreak, currentStreak)`. Corrupt JSON → reset to the empty progress, never throw.

`resolveStreakForDisplay`: `alive = last === today || diffUtcDays(last, today) === 1`. If not alive, show `current = 0` (the stored value is reset on the next completion per rule 2).

Recording: `onMatchCompleted(summary)` with `summary.mode === "daily"` builds the entry from `summary.dailyDateUtc` (server date, never the device clock) and calls `recordCompletion`. A 409 `DAILY_ALREADY_PLAYED` body also feeds `recordCompletion`, so a new device rebuilds the card (streak stays local and will be 1 there; accepted until accounts).

### 1.4 Lobby: Daily mode card + CTA

`ModeCard` stays a `role="radio"`, so **no buttons are nested inside it**. All actions live in the existing sticky CTA bar, which becomes mode-aware. This supersedes the PB02 §1.2 row "disables selection": a completed Daily stays selectable so its result is readable.

**Streak pill:** 12×12 pixel flame sprite (inline SVG, `shape-rendering="crispEdges"`, 3-step ramp `--fk-krill` → `--fk-gold` → `#FFF3C4`), then `3-day streak` (Barlow 600 `text-xs`, tabular). Zero streak: grey flame + `Start a streak today`. Never an emoji in the UI.

**State A: not yet played today**

```
┌ DAILY ─ Daily #12 ──────────── [12 DEC UTC] ●┐   chip + title; date badge = Jersey 10 k=1, `DD MMM UTC` uppercase
│ Same 7 prompts for everyone today.           │
│ [flame 3-day streak] [0 Skin Bonus · Fair Field]  Resets in 05:12:09 │
└──────────────────────────────────────────────┘
CTA bar: [ PLAY DAILY ]                            primary plinth (label replaces `Kick off` when Daily selected)
```

**State B: completed today**

```
┌ DAILY ─ Daily #12 ──────────── [12 DEC UTC] ●┐
│ Daily complete · 485 / 700                   │   gold tabular score
│ ▮ ▮ ✕ ▮ ▮ ▮ ▮   (7-pip strip, tier colours)  │   ShotStrip `size="pip"` (8×8 squares, miss = outline ✕), aria-label "Shots: goal, goal, miss, …"
│ [flame 4-day streak] Best 9   Next Daily in 05:12:09 │
└──────────────────────────────────────────────┘
CTA bar: [ PLAY CASUAL ]  [ Share result ]         primary + secondary pair
```

| Element | Spec |
| --- | --- |
| `Play Daily` | Calls `createMatch({mode:"daily", clientId})`. If 409 `DAILY_IN_PROGRESS`, the match resumes (§1.2). If 409 `DAILY_ALREADY_PLAYED`, the card switches to State B with toast `You've already played today's Daily.` |
| `Play Casual` | Selects Casual (persists `lastMode`) **and** starts a Casual match in one tap. |
| `Share result` | `formatMatchShareText` built from the stored entry (a `MatchSummary`-shaped adapter). Share flow per PB02 §1.8. Title stays `Football Krillion — Daily Challenge`; add `Daily #12` to the first line. |
| Countdown | `Next Daily in HH:MM:SS` from `useUtcDayClock`. SR text updates once a minute only (`aria-live="off"` on the ticking span, separate visually hidden `Next Daily in 5 hours 12 minutes`). |
| Midnight rollover | State B → State A in place. Streak pill re-resolves (still alive for the new day). |

### 1.5 Daily Full Time

Unchanged from PB02 §1.8, plus: header line `Daily #12 · 12 Dec UTC`; streak pill under the total (`4-day streak` and, when a record, `New best!` in gold); action row `Share result` (primary) · `Play Casual` · `Switch mode`. Krill Coins chip is shown (Daily earns base coins). **O5:** the shot list never renders rare examples in Daily. The server already returns `{}`; the UI additionally gates on `mode !== "daily"` (defence in depth, tested).

---

## 2. Casual Mode: replayable foundation

### 2.1 Anti-repeat rotation (server, `selectPoolPrompts`)

`createMatch({mode:"casual", clientId})` reads `recent = store.listRecentPromptIds(clientId, "casual", 2)` (prompt ids of that client's last 2 **created** casual matches; creation counts, so quitting can't farm a re-roll). The exclusion ladder picks the first level whose filtered pool has ≥ 7 prompts:

1. exclude prompts from the last 2 casual matches;
2. exclude the last 1 match only;
3. no exclusion (pool too small: current synthetic/curated pool sizes make this the honest fallback).

The ladder filters `effectivePool` **before** the `packId` filter and the Christmas festive-slot priority, so both still work on the reduced pool. If the festive subset empties after exclusion, festive priority simply yields fewer slots. No `clientId` → level 3 (current behaviour). The server uses the injected `rng`, so tests are deterministic.

### 2.2 Wallet persistence

- Contract: `SkinInventoryRepository.creditKrillCoins(amount: number, sourceMatchId: string): Promise<PlayerSkinInventory>`. **Idempotent by `sourceMatchId`**: the local adapter keeps `creditedMatchIds` (newest 100) inside the inventory blob. Rejects non-integer or negative amounts.
- Shell: drop `useState(300)`. Hydrate `krillCoins` from `getInventory()` on mount (the inventory's existing default is the starting balance). Replace `setKrillCoins(prev + …)` with `await inventoryRepo.creditKrillCoins(summary.krillCoinsEarned, summary.matchId)` → set state from the returned inventory. This applies to **every** mode (PRD §5.3: coins come from Daily and Casual). Ranked inherits it until PB10 decides otherwise.
- Coin values stay `PROVISIONAL_KRILL_COINS_CONFIG` (PRD §11.3 TBD) and are labelled as such in handoff, not in UI.

### 2.3 Lobby: Casual card + CTA

```
┌ CASUAL ─ Casual Mode ────────────────────── ●┐
│ Unlimited matches. Your skin boosts your score. │
│ [▲ SR Playmaker #10 · Sample] [Skin bonus +10%] [+10% Krill Coins] │
│ [krill 1,240 Krill Coins]                     │
└──────────────────────────────────────────────┘
CTA bar: [ PLAY CASUAL ]
```

| Element | Spec |
| --- | --- |
| Skin summary | Rarity glyph + code + name (fixture suffix stripped, `Sample` micro-chip for synthetic skins). |
| Bonus chips | Exactly `resolveEffectiveSkinBonuses("casual", skin)`, the same source the server applies. That keeps the preview honest: it shows what will be scored. If the result is empty or no skin is equipped: neutral chip `Starter skin · cosmetic preview` (brief string). PB09 only changes the data source, not this layout. |
| Wallet | `KrillIcon` + `1,240 Krill Coins` (`toLocaleString("en-US")`, `--fk-krill`). Same number as the top bar. |
| CTA | `Play Casual`. Ranked keeps `Kick off`. |

### 2.4 Casual Full Time

| Part | Copy / rule |
| --- | --- |
| Score | `Total` 270 · `Base score 245 · Skin bonus +25` (emerald). A bonus of 0 still shows `Skin bonus +0` so the breakdown stays explainable. |
| Rewards | `+44 Krill Coins`, then a tick-up of the top-bar balance (600 ms, reduced motion: instant). |
| Rare examples (O5: Casual shows them) | In each **expanded** `ShotRow`: `Rare answer: {canonicalName}` + tier chip (`SCREAMER`, etc.) from `rareExamples[promptId]`. Hidden when the entry is missing or when it equals the player's own matched canonical. Collapsed rows never show it. |
| Actions | `Play again` is **primary** (one tap → `starting`, same mode/theme/skin, new `createMatch` with `clientId`). `Share result` and `Switch mode` are secondary. Keyboard focus lands on `Play again` after the total's count-up. |

---

## 3. Procedural audio engine (Web Audio API, zero assets)

### 3.1 Files

```
src/engine/audio/
  audioEngine.ts     // singleton: context, buses, unlock, mute, voices, limiter (no React)
  recipes.ts         // pure param tables + build functions (ctx, dest, t0, params) => Voice
  noise.ts           // white + pink (Paul Kellet) AudioBuffers, generated once per context
  soundRouter.ts     // pure: (MatchSoundEvent, { theme }) => SoundCue[]
  index.ts
src/components/audio/useSoundEngine.ts   // binds isMuted + theme, installs unlock + delegated ui_tap
```

No MP3/WAV, no Tone.js (bundle weight is not needed for this palette). Works offline and when self-hosted.

### 3.2 Context, unlock, SSR safety

- `getAudioCtor()` returns `window.AudioContext ?? window.webkitAudioContext ?? null`. When `typeof window === "undefined"` or there is no ctor (SSR, jsdom), the engine is a **no-op object**: every method returns without throwing.
- Context is created lazily inside the first user gesture: `new Ctor({ latencyHint: "interactive" })`.
- Unlock: `window.addEventListener` for `pointerdown`, `touchend`, `keydown` (`{ capture: true, passive: true }`). The handler creates or resumes the context, then plays a 1-frame silent buffer (iOS WebKit), then builds the noise buffers. Listeners are removed once `ctx.state === "running"`.
- iOS interruption (calls, Siri, background): on `visibilitychange → visible` and on the next gesture, if `state !== "running"` → `resume()` (catch and ignore). `play()` while not running is dropped silently (no queueing: late sounds feel wrong).
- Every `play()` body is wrapped in try/catch, and failures go to `console.debug` only in dev.

### 3.3 Mix graph, priority, polyphony, cooldowns

```
voice → categoryBus{ ui: 0.55, sfx: 0.85, crowd: 0.6, music: 0.7 } → master (0.7) → DynamicsCompressor → destination
compressor: threshold −14 dB, knee 6, ratio 8, attack 0.003 s, release 0.15 s   (soft limiter)
```

Voice record `{ id, priority, startedAt, stop(at) }` lives in a `Set`. `stop` ramps the voice gain to 0.001 over 20 ms and then calls `stop()` on its sources. Rules:
- Global cap **14** voices (a voice is one cue, not one oscillator). Per-sound `maxInstances`.
- Over the cap: steal the **oldest voice with the lowest priority that is strictly lower than the incoming one**. If none qualifies, drop the incoming cue.
- `cooldownMs` per sound id: if `now − lastPlayed[id] < cooldownMs`, drop the cue. Measured with the injected `now()` (tests).
- Envelopes never ramp to 0 (always `0.001`), and every voice starts at `ctx.currentTime + 0.005` (< 10 ms scheduling latency; target < 200 ms gesture-to-sound is met with large margin).

### 3.4 Mute

Single source: `UserPreferences.isMuted` (this **is** the brief's `fk_sound`; no new key). `useSoundEngine({ isMuted, theme })` calls `engine.setMuted(isMuted)` in an effect. Both the top-bar Sound button and the Match menu toggle already call `handleToggleSound`, so they stay in sync. `setMuted(true)`: master `setTargetAtTime(0.0001, t, 0.01)`, stop **all** active voices (`stop(t + 0.03)`), clear the set, and refuse new cues. `setMuted(false)`: master ramps back to 0.7 over 40 ms. The engine starts muted, and the shell passes `isMuted: prefsHydrated ? isMuted : true` (new `prefsHydrated` flag set after `getPreferences()` resolves), because the shell's `isMuted` state defaults to `false` and would otherwise unmute before a persisted mute is read.

### 3.5 Event wiring (extends existing `MatchSoundEvent`)

`MatchSoundEvent` becomes a discriminated union (string variants kept as `type`):

```ts
| { type: "prompt_preview" }                          // new: preview begins (card reveal)
| { type: "answer_selected" }                         // new: combobox selection committed
| { type: "lock_in" } | { type: "kickoff_whistle" } | { type: "time_up" } | { type: "full_time_whistle" }
| { type: "tick"; secondsLeft: 1 | 2 | 3 | 4 | 5 }    // payload added
| { type: "kick_contact"; outcome: GoalOutcome }      // new: stage "contact" event
| { type: "goal"; tier: GoalTier }                    // replaces goal_{tier}
| { type: "miss"; animationId: GoalAnimationId | null } // payload added; null = timeout with no kick
```

**Stage contact:** `StageAnimationEvent.type` gains `"contact"`, emitted by `stadiumStageController` when playback crosses `contactTimeMs` (the frame the boot meets the ball; the hit-stop freeze comes after it, so the snap lands on the freeze). `contactTimeMs` is per-rig, so the controller reads it from the timeline it already resolved for this run and also returns it from `PLAY_ANIMATION` (`{ contactAtMs }`) for the fallback. If no `contact` event arrives within `contactAtMs + 150 ms` of animation start (stage unmounted, reduced motion, tab throttled), `useMatchFlow` fires the fallback once. A per-run `contactFiredRef` dedupes. Impact keeps the existing `MATCH_UI_TIMING.impactFallbackMs` (750 ms) path.

| Event (from `useMatchFlow` / shell) | Cue(s) via `soundRouter` | Timing |
| --- | --- | --- |
| delegated `click` on `button.btn, [data-sfx="tap"]` (not `[data-sfx="none"]`), shell level | `ui_tap` | on click |

Buttons that already own a flow sound carry `data-sfx="none"`: `Lock in`, the mode CTA (`Play Daily` / `Play Casual` / `Play again` / `Kick off`, whose whoosh/whistle follows), and both Sound toggles (no click as you mute).

| `answer_selected` | `ui_select` | on selection |
| `lock_in` | `ui_lockin` | on press |
| `prompt_preview` | `preview_whoosh` | preview start |
| `kickoff_whistle` | `whistle_kickoff` | preview → answering |
| `tick` 5, 4 | `countdown_tick` | each second |
| `tick` 3, 2, 1 | `countdown_urgent` (pitch step by `secondsLeft`) | each second |
| `time_up` | `countdown_urgent` (variant `final`) | deadline |
| `kick_contact` | tap_in / inside_box → `kick_tap`; outside_box / screamer → `kick_power`; half_field → `kick_cannon`; miss → `kick_power` | stage contact |
| `goal` | `net_swish` + `goal_fanfare(tier)` (+ `christmas_chime` if `theme === "christmas"`) | stage impact |
| `miss` `miss_hit_the_woodwork` | `miss_woodwork`, then `miss_groan` at +120 ms | impact |
| `miss` `miss_fingertip_save` | `miss_save`, then `miss_groan` at +120 ms | impact |
| `miss` `miss_skied_over_the_bar` / `null` | `miss_groan` | impact |
| `full_time_whistle` | `whistle_fulltime` | prompt 7 → Full time |

Theme comes from shell state passed into `useSoundEngine`, **not** from reading `data-theme` in the DOM.

### 3.6 Recipes (starting values; tune by ear in the feel check §3.7)

Gains are per-voice peak, before bus/master. `P` = priority (1 low … 5 high), `CD` = cooldown ms, `Max` = max instances.

| Id | Recipe | Dur | Peak | P / CD / Max |
| --- | --- | --- | --- | --- |
| `ui_tap` | White noise 12 ms → bandpass 3200 Hz Q 1.2, plus sine 1800→1200 Hz exp over 20 ms. Attack 1 ms, exp decay 40 ms. | 40 ms | 0.18 | 1 / 40 / 2 |
| `ui_lockin` | `ui_tap` shape, lower and heavier: sine 900→500 Hz, noise bandpass 1800 Hz, decay 70 ms | 70 ms | 0.22 | 3 / 150 / 1 |
| `ui_select` | Two triangle blips 880 Hz then 1320 Hz (fifth), 45 ms each, 35 ms apart, lowpass 4000 Hz | 125 ms | 0.14 | 2 / 60 / 1 |
| `preview_whoosh` | Pink noise → bandpass Q 0.9 swept 400→2400 Hz (exp, 350 ms). Gain 0.001→0.22 at 180 ms → 0.001 at 450 ms | 450 ms | 0.22 | 2 / 500 / 1 |
| `whistle_kickoff` | Sines 3000 Hz + 3040 Hz (40 Hz beat) into a gain AM-modulated by a 28 Hz sine LFO (depth 0.6: the pea trill). Pitch glide 2950→3000 Hz in 40 ms. Breath: white noise highpass 4000 Hz at 0.03. Lowpass 6500 Hz. Attack 15 ms, hold 380 ms, release 60 ms | 455 ms | 0.20 | 4 / 800 / 1 |
| `countdown_tick` | Square 1000 Hz → lowpass 2500 Hz, attack 1 ms, decay 30 ms | 30 ms | 0.12 | 3 / 700 / 1 |
| `countdown_urgent` | Square at 1200 / 1320 / 1480 Hz for 3 / 2 / 1 s, plus a sine one octave below at half gain, decay 60 ms. `final`: sawtooth 600→300 Hz over 180 ms, lowpass 1800 Hz | 60–180 ms | 0.16 | 3 / 700 / 1 |
| `kick_tap` | Body: sine 120→60 Hz exp 60 ms. Snap: white noise 8 ms highpass 2500 Hz at 0.2 | 70 ms | 0.35 | 4 / 120 / 1 |
| `kick_power` | Body: sine 160→45 Hz exp 120 ms, plus triangle 90 Hz 40 ms at 0.2. Snap: noise 12 ms bandpass 1800 Hz at 0.25 | 130 ms | 0.50 | 4 / 120 / 1 |
| `kick_cannon` | Body: sine 180→38 Hz exp 180 ms through WaveShaper (tanh, k = 8). Thump: noise lowpass 400 Hz 150 ms at 0.3. Snap: 15 ms bandpass 2200 Hz at 0.3 | 190 ms | 0.60 | 5 / 120 / 1 |
| `net_swish` | White noise → bandpass Q 0.7 swept 6000→3500 Hz → highpass 2000 Hz. Attack 10 ms, exp decay to 280 ms | 280 ms | 0.25 | 4 / 200 / 1 |
| `miss_woodwork` | FM: carrier 1180 Hz, modulator ×1.41, index 600 Hz decaying to 0 over 250 ms, plus inharmonic sines 2950 / 4210 Hz (decays 350 / 200 ms), carrier decay 600 ms. Clank: noise 6 ms highpass 3000 Hz | 600 ms | 0.22 | 4 / 300 / 1 |
| `miss_save` | Sine 220→110 Hz 70 ms (0.35), noise lowpass 900 Hz 60 ms (0.25), glove slap noise 10 ms highpass 1500 Hz (0.15) | 80 ms | 0.35 | 4 / 300 / 1 |
| `miss_groan` | Pink noise → lowpass swept 700→350 Hz over 1.2 s → peaking 500 Hz +6 dB. Attack 250 ms, release 1.1 s. Routed to `crowd` bus | 1.4 s | 0.18 | 2 / 1000 / 1 |
| `goal_fanfare` | Per-tier table below. Chord voices square/triangle/saw at ≤ 0.10 each so the sum stays < 0.5 pre-compressor. Crowd layer on the `crowd` bus | 1.2–3.5 s | see below | 5 / 400 / 1 |
| `christmas_chime` | Glockenspiel: E6 G6 B6 E7 at 60 ms steps, each with partials f, 2.76f, 5.40f (gains 1 / 0.35 / 0.12), exp decay 700 ms. Sleigh bells: 6 noise bursts 30 ms, bandpass 8000 Hz Q 4 + highpass 6000 Hz, every 70 ms ± 10 ms jitter (injected rng). Starts 80 ms after the fanfare | 900 ms | 0.07 | 3 / 400 / 1 |
| `whistle_fulltime` | Same voice as `whistle_kickoff`. Blasts: long 600 ms · gap 150 · short 250 ms · gap 150 · long 900 ms | 2.05 s | 0.20 | 5 / 3000 / 1 |

**`goal_fanfare` tiers** (notes in Hz: C5 523.25, E5 659.25, G5 783.99, C6 1046.5, D5 587.33, F#5 739.99, A5 880, D6 1174.66, G4 392, C3 130.81)

| Tier | Musical layer | Crowd layer (pink noise) |
| --- | --- | --- |
| `tap_in` | One square stab C5+E5+G5, 180 ms, at 0.08 each | bandpass 1000 Hz Q 0.5, swell to 0.12 at 300 ms, 1.2 s |
| `inside_box` | Square arp C5 E5 G5 (70 ms steps), then chord 250 ms | 0.16 peak, 1.6 s |
| `outside_box` | Arp C5 E5 G5 C6 (65 ms), chord + triangle bass C3 300 ms | 0.20 peak, 2.0 s |
| `screamer` | Arp D5 F#5 A5 D6 ×2 octaves (8 notes, 55 ms). Brass chord D major: sawtooth → lowpass with filter envelope 800→2600 Hz, 500 ms | 0.26 peak, 2.6 s, plus a 2500 Hz roar band at 0.08 |
| `half_field` | Brass call G4 C5 E5 (triplet 90 ms) → sustained C major 900 ms on saws detuned ±7 cents, 5.5 Hz vibrato after 300 ms. Chiptune sparkle: square C6 E6 G6 C7 looped 4× at 45 ms | 0.32 peak, 3.5 s: low rumble 400 Hz + roar 1500 Hz, 0.7 Hz swell LFO depth 0.2 |

### 3.7 Feel check (manual, log honestly in handoff)

Desktop Chrome, iOS Safari (silent switch **off**), Android Chrome: first tap unlocks; type fast in the combobox (no clicks pile up); spam buttons (no clipping); fanfare tiers audibly escalate; Christmas chime only in Winter Krillion; mute mid-fanfare cuts within ~30 ms; tab away and back on iOS still plays.

---

## 4. Acceptance criteria

| ID | Criterion | Test (Vitest, jsdom unless noted) |
| --- | --- | --- |
| `PB05-1` | UTC clock is correct | `getUtcDateKey` at `23:59:59.999Z` vs `00:00:00.000Z`. `formatCountdown(getNextUtcMidnightMs(t) − t)` for t = noon → `12:00:00`, and clamps negatives. `getDailyNumber(DAILY_EPOCH_UTC) === 1`. Independent of `TZ` (run with `TZ=Pacific/Kiritimati` and `TZ=America/Adak`). |
| `PB05-2` | Streak rules | `applyDailyCompletion`: first → 1; next day → +1; gap ≥ 2 days → 1; same day twice → unchanged object (idempotent); older date → streak untouched; `bestStreak` monotonic; corrupt storage → empty progress. `resolveStreakForDisplay` alive today/yesterday, 0 after a gap. |
| `PB05-3` | Server Daily lock | Service with injected `now`: same pack for two clientIds on one date. Second create, same clientId → 409 `DAILY_IN_PROGRESS`; after complete → 409 `DAILY_ALREADY_PLAYED` with summary. Mismatched `dailyDateUtc` → 409 `DAILY_DATE_ROLLED`. Missing clientId → 400. New UTC day → 201. Forfeit-complete counts unanswered prompts as misses. |
| `PB05-4` | O5 anti-spoiler | `completeMatch` on Daily → `rareExamples` is `{}`. Rendered Daily Full Time contains no `Rare answer:` text even with a stubbed non-empty map. Casual renders it in expanded rows only. |
| `PB05-5` | Casual anti-repeat | Seeded rng + pool of 21: three consecutive matches for one clientId share no prompt with the previous two. Pool of 10 falls back to level 2, pool of 7 to level 3. No clientId → old behaviour. Christmas theme still yields festive prompts when available. |
| `PB05-6` | Wallet persistence | `creditKrillCoins(44, "m1")` twice → balance +44 once. Survives a repository re-create (same storage). Negative/non-integer rejected. Shell hydrates from inventory (no hard-coded 300). Daily completion credits base coins. |
| `PB05-7` | Lobby states | Daily not played: `Play Daily`, streak pill, `0 Skin Bonus · Fair Field`. Completed: `Daily complete`, `485 / 700`, 7 pips, `Next Daily in`, CTA pair `Play Casual` + `Share result`, no button nested in `role="radio"`. Fake timers across 00:00 UTC → State A. Casual chips equal `resolveEffectiveSkinBonuses("casual")`; empty → `Starter skin · cosmetic preview`. |
| `PB05-8` | Audio safety | (a) Module import + every method under jsdom without `AudioContext` → no throw. (b) With a mock ctor: no context before a gesture; `pointerdown` creates + resumes it; listeners removed when running. (c) `setMuted(true)` stops all active voices and drops new cues. (d) Cooldown: 5 `ui_tap` at t = 0, 25, 50, 75, 100 ms → 3 played (0, 50, 100) (40 ms CD, injected `now`). (e) Voice cap: 15th low-priority cue dropped, a `goal_fanfare` steals the oldest P1. (f) No `exponentialRampToValueAtTime(0, …)` anywhere (spy). (g) `soundRouter` table: every row of §3.5, `christmas_chime` iff theme is christmas, `miss_groan` follows woodwork/save; clicking a `data-sfx="none"` button (Lock in, Sound toggle) plays no `ui_tap`, and Lock in plays `ui_lockin` exactly once. (h) Contact fallback fires once when the stage never emits `contact`. |

Device checks (not automatable, must be run and logged): §3.7 feel check, plus V-1 from PB02 re-run on the new lobby CTA pair at 360 px width.

---

## 5. Copy deck additions

| Key | String |
| --- | --- |
| Daily card | `Daily #{n}` · `{DD MMM} UTC` · `{n}-day streak` · `Start a streak today` · `0 Skin Bonus · Fair Field` · `Resets in {HH:MM:SS}` |
| Daily complete | `Daily complete` · `{score} / 700` · `Best {n}` · `Next Daily in {HH:MM:SS}` · `New best!` |
| CTAs | `Play Daily` · `Play Casual` · `Play again` · `Share result` (Ranked keeps `Kick off`) |
| Daily errors | `You've already played today's Daily.` · `A new Daily just started. Refreshing…` (on `DAILY_DATE_ROLLED`) |
| Daily quit | `Quit today's Daily?` · `Your Daily ends here and unanswered prompts count as misses. You can't replay it today.` · `Keep playing` · `Quit Daily` |
| Casual | `Starter skin · cosmetic preview` · `{n} Krill Coins` · `+{n} Krill Coins` · `Rare answer: {name}` |

---

## 6. Open decisions (interim behaviour ships; PO to confirm)

| # | Question | Interim |
| --- | --- | --- |
| D1 | Daily lock at **creation** with quit = forfeit (abandon = resumable since 2026-12-24, §1.2) (resolves PB02 O2 for Daily)? | Yes, as §1.2. Alternative (lock at completion) leaks the pack. |
| D2 | Guest `clientId` is a soft guard only. Acceptable until accounts? | Yes; hard guard keyed by `userId` in PB10/PB11. |
| D3 | `DAILY_EPOCH_UTC` (which day is Daily #1)? | `2026-12-01` **PLACEHOLDER** (so 12 Dec = `Daily #12`, matching the mockups). |
| D4 | Lobby CTA becomes mode-labelled (`Play Daily` / `Play Casual`), superseding PB02's `Kick off` for those modes and its "disable completed Daily" rule. | As §1.4 / §2.3. |
| D5 | Should Daily keep awarding Krill Coins (PRD §5.3 says yes; values TBD §11.3)? | Yes, base coins only. |
| D6 | Full-time whistle pattern: brief says long-short-long; many leagues use three blasts with the last long. | Long-short-long. |

**Implementation scope reminder:** new files `src/engine/daily/*`, `src/engine/audio/*`, `src/components/audio/useSoundEngine.ts`, `src/repositories/local/{clientIdentity,localDailyProgressRepository}.ts`. Contract changes in `src/contracts/repositories.ts`, `StageAnimationEvent`, `MatchSoundEvent`, `ServerTriviaStore`, `POST /api/matches`. Do not touch scoring or `isSkinBonusActive` (Ranked/Daily stay at 0 bonus).

# PB09 Spec: Casual Skin Bonuses

> **Status:** decided on 26 Dec 2026. The owner approved D1, D2, D4, D5, D6 and D7, and turned down D3. Everything is built, and the owner approved the pictures of the Mythic rainbow trail (D6) the same day. Results: §6.
> **Sources:** PRD §4.1, §5.2, §6.1, F05, F06, §11; `docs/pb08-gacha-spec.md` §6.
> **Not here:** Ranked (PB11), accounts (PB10), Christmas skins (PB15), new trivia data.

## 1. What works today

Checked on a build of `924277c` (copy, port 3919), 25 Dec 2026. One full match per rarity through the API with the same seven shots (Tap In, Tap In, Inside, Outside, Screamer, Half Field, miss), then Mythic, Legendary, Epic and Common in Chrome.

| Skin | Mode | Base | Skin bonus | Coins |
| --- | --- | --- | --- | --- |
| Common | Casual | 270 | 8 | 47 |
| Rare | Casual | 270 | 18 | 47 |
| Epic | Casual | 270 | 28 | 52 |
| Legendary | Casual | 270 | 42 | 47 |
| Mythic | Casual | 285, one shot upgraded | 57 | 48 |
| Legendary, Mythic | Ranked | 270 | 0 | 47 |
| Mythic | Daily | 270 | 0 | 127, 80 of them for the Daily |

Daily and Ranked give no bonus, no hint, no upgrade and no extra time. The server decides all of it.

## 2. What is wrong or missing

| # | Finding | Evidence |
| --- | --- | --- |
| G1 | **Bug: the Legendary hint is spent but never shown.** The server sends it, the button disappears, nothing appears. | 12 of 12 tries, six screen sizes. `useMatchFlow.ts` sends `HINT_SPENT` first, which sets `hintUsed`; `USE_HINT` then refuses (`matchReducer.ts`). Since `27a0d34`, 24 Dec. The tests cover each step, never both |
| G2 | The hint would often be useless even when shown. | In 73 of 125 Casual questions the country or era is the same for every answer, or is already in the question. In 63, no answer has a country or era that helps |
| G3 | The hint always points to the most popular answer, worth 10 points. | All 125 questions |
| G4 | A Common skin gets +0 for a Tap In: 3% of 10 rounds to 0. Penguin is every new player's first skin. | Table in §1, and seen on a 320×568 phone |
| G5 | Points from the Mythic upgrade are counted as Base score, so "Base + Skin bonus" is not true for that shot. | Tap In shows +25 Base, +5 bonus; the answer itself was worth 10 |
| G6 | Epic is the only skin that pays extra coins, so the best skin for collecting is Epic, not Legendary or Mythic. | §1, coins |
| G7 | Full Time does not say which coins came from the skin. | "+54 Krill Coins" for Epic |
| G8 | On a phone the lobby cuts off the second bonus, and at 320×568 all of them. | `docs/pb09-proof/today-phone.png` |
| G9 | Asking for a hint takes the cursor out of the answer box. | Focus was on the page body in 12 of 12 tries |
| G10 | No skin gives extra time. The Mythic effect is an empty table (`skinFx.ts`). | Code |

## 3. Decisions for the owner

| # | Question | Recommendation |
| --- | --- | --- |
| D1 | Rare: +6% score or +2 seconds | Bear and Royal Guard keep +6%. **Cool Blue gets +3% and +2 seconds.** With +2 seconds alone it would be worse than a Common for anyone who never runs out of time |
| D2 | What the hint says | **Initials of an Inside the Box answer (25 points)**, for example "Initials T.H." or "Starts with G", plus the country or era when it narrows the answers. Works on all 125 questions with the data we have. Changes the PRD, which says country or era. **Owner, 26 Dec: no initials for countries.** The 17 questions answered with a country give the number of letters and the continent, for example "7 letters · Europe". Approved 26 Dec, with no penalty for using the hint |
| D3 | The +0 on a Tap In | A goal always earns at least +1. **Turned down by the owner, 26 Dec: Common keeps +0 for a Tap In** |
| D4 | Points from the upgrade | **Count them as Skin bonus.** The same Tap In then shows +10 Base, +20 bonus. The total stays 30. Coins follow Base, so one upgrade pays 1 to 3 coins less |
| D5 | Coins for Legendary and Mythic | **+10% as well**, the same as Epic |
| D6 | The Mythic effect | **A short rainbow trail on Wildcat, in every mode, because it is only cosmetic**, plus a clear "RARITY UPGRADE" moment when the upgrade happens in Casual. Pictures before and after come first; nothing goes live until they are approved. #13–#15 draw the striker themselves and keep their look |
| D7 | Coin formula, still named "provisional" | **Final as approved in PB08**: 20 + points ÷ 10 |

G1, G7, G8 and G9 are repairs and need no decision. The screens keep their layout; pictures on phone and desktop come with the result.

## 4. Balance

Temporary script, 200,000 matches per player type, seed 20261225, deleted after use. Score levels follow the PB08 players. The mix of goals is an assumption: there is no play data yet.

Average bonus points per match, today's rules:

| Player | Base | C | R | SR | SSR | UR |
| --- | --- | --- | --- | --- | --- | --- |
| Light | 116 | 3 | 9 | 12 | 19 | 27 + 20 from the upgrade |
| Regular | 194 | 6 | 14 | 21 | 31 | 43 + 21 |
| Heavy | 287 | 9 | 19 | 30 | 45 | 62 + 23 |

- The order C < R < SR < SSR < UR holds for every player. The percentages stay as they are.
- **D2:** the new hint is worth at most 29 points (25 + 15%), when the player would otherwise have missed. That puts Legendary at 60 for a regular player, still under Mythic's 64. For a light player the best case is level with Mythic (48 and 47).
- **D5:** a regular player earns about 4 coins more per Casual match, which they can already get by wearing an Epic. In the PB08 simulator (6,000 players per group) all 14 skins take 98, 39 and 13 days with the +10%, against 100, 41 and 14 without any skin bonus.

## 5. Order of work after approval

1. Rules on the server and in the match engine, tests first: hint shown and spent once, new hint text, upgrade split, coins, Cool Blue. One full match test per rarity in all three modes.
2. Screens: Full Time coins ("+54 Krill Coins, 5 from your skin"), upgrade message, lobby bonuses on phones, focus back in the answer box.
3. Pictures of the Mythic effect for the owner, before it is switched on.
4. Full tests, typecheck, lint, build in the copy, phone and desktop sizes, documents.
5. The Phase 2 bug search with three agents (`.agent/rules.md` §9.7).

Tests that state the old rules change with D2 and D4 (`serverTriviaService.test.ts`: Tap In upgraded as 25 + 5). No golden values change.

## 6. Results, 26 Dec 2026

| Topic | Now |
| --- | --- |
| Hint (G1, G2, G3, G9) | Shown next to the question category, in place of the Hint button. Checked at all six sizes. The cursor stays in the answer box |
| Upgrade (G5, D4, D6) | A Tap In shows +10 Base and +20 bonus. The banner says "RARITY UPGRADE"; the result panel says "Up from TAP IN" |
| Coins (G6, G7, D5) | Legendary and Mythic also pay +10%. Full Time says "+54 Krill Coins (5 from your skin)" |
| Lobby on phones (G8) | All bonuses in one line above the Play button. Hidden on screens lower than 600 px, where it would cover the mode cards |
| Cool Blue (G10, D1) | +3% and +2 seconds |
| Rainbow trail (D6) | On for Wildcat in every mode: `createSkinFx` in `src/engine/stage/skinFx.ts`. Not drawn with reduced motion |

Full Mythic matches in Chrome at 390×844, 844×390, 768×1024 and 1280×800 gave the same numbers: 295 + 77 = 372 points and 54 coins. At 320×568 and 390×520 only the lobby, the first question and the first result were checked. Tests play a full match per rarity in Casual, Daily and Ranked; Daily and Ranked give no bonus.

Pictures: `docs/pb09-proof/ui-phone.png` (new screens), `rainbow-desktop.png` and `rainbow-phone.png` (trail before and after).

Not tested: Safari and a physical phone.

The Phase 2 bug hunt changed two hint rules: an answer whose initials are accepted as an answer (P.S.G., M.U.) is never the hint, and the continent is only named when the answers come from several continents. A hint asked again for the same question returns the same text.

# PB08 Spec: Locker Room, Gacha and Shard Shop

> **Status:** D1–D8 approved by the owner and built, 25 Dec 2026. The owner tried the built version, had the reveal sound corrected (§7), then asked for the commit. Pictures of the game itself: `docs/pb08-proof/game-*`.
> **Sources:** PRD §5.2, §5.3, §6, §9 (F05), §11; `docs/pb07-roster-signature-spec.md`.
> **Reviewed:** the design was checked with GPT-6.3 Astra and Gemini 4 Neon on 25 Dec; what changed is in §9.
> **Not here:** tuning the Casual bonus (PB09), Ranked rewards (Phase 3), Christmas skins and banner (PB15), accounts (PB10).

## 1. Decisions, all approved by the owner

| # | Question | Decision |
| --- | --- | --- |
| D1 | Where coins, skins and pity live before there is a login | On the server, one wallet per device id. §3 |
| D2 | Coins players already have in the browser | Copied to the server once, at most 2,000 coins. §3 |
| D3 | Lock skins the player does not own | Yes, but any skin can be tried on. §4 |
| D4 | First skin of a new player | Penguin (Common). Players who already have Playmaker keep it. §4 |
| D5 | First banner | All-Star Mix only. §5 |
| D6 | Prices and shards | 100 coins a pull, Daily pays 80 more, table in §6 |
| D7 | Look of the page and the reveal | "The Tunnel". §7, pictures in `docs/pb08-proof/` |
| D8 | A player who owns all 14 skins | Coins are kept for the next skins; spare kits become a later item. §6 |

## 2. What the code did before PB08

- Every one of the 14 skins can be worn for free. The Locker Room saves the choice in the preferences and never looks at the inventory, although the inventory lists only Playmaker as owned.
- The Casual bonus is already on: score, extra time, hint and rarity upgrade run on the server, and it trusts the skin id the browser sends. So anyone can wear the Mythic Wildcat (+20%) now. PB08 closes this with the ownership check.
- Coins are added in the browser (`localStorage`), so they can be edited. The amount per match is worked out on the server.
- Coin loophole: start Casual, send one wrong answer, quit, and the match still pays 20 coins.

## 3. Wallet on the server (D1, D2)

- **What:** coins, tickets, shards, owned skins, equipped skin, pity per banner, matches already paid. Key: the device id the Daily already uses.
- **Where:** its own file, `.data/wallets.json`, behind a `WalletStore` interface, so PostgreSQL replaces it later without touching the rules. It is not part of `local-state.json`: an unreadable match file is skipped today and overwritten on the next save, and that must never happen to a collection. An unreadable wallet file stops writes and is kept.
- **Rolls:** `crypto.randomInt` on the server. The browser sends banner, count and a request id. Price, pity, result and shards are one locked write. If the lock is not free, the pull is refused and nothing is spent.
- **Lost connection:** the same request id returns the same result, so a retry never pays twice.
- **Match coins:** paid by the server when it completes the match, once per match id.
- **Matches:** a skin that is not owned is replaced by the equipped one before the match starts.
- **Move (D2):** the first visit sends the old coins, tickets and Playmaker once. The cap is there because browser data can be edited.
- **Limits until PB10:** another browser or phone is another wallet, and clearing the browser loses it. Safari can clear this storage after 7 days without a visit, so the server also keeps the device id in a cookie. Several servers sharing one file stay postponed (B11, B12, B14).

| Route | Does |
| --- | --- |
| `GET /api/wallet` | wallet and active banners |
| `POST /api/wallet/import` | the one-time move |
| `POST /api/wallet/equip` | wear an owned skin |
| `POST /api/gacha/pull` | 1 or 10 pulls, with coins or tickets |
| `POST /api/gacha/shop` | buy one missing skin with shards |

## 4. Locker Room (D3, D4)

- **Filter:** All, Players, Animals, Clubs, Crossover, each with its owned count. On a phone the row scrolls sideways.
- **Locked skins** stay in the list with a faded but readable shirt and a lock. Tapping one puts it on the seated player ("Trying on") without equipping it. The card shows its shard price and a button to the Gacha.
- **Animation preview:** a "Celebration" button plays the skin's own celebration on the real pitch, using the clip player that already exists, then returns to the Locker Room. No new art.
- **Why Penguin:** 82% of the published rates are Common or Rare. With an Epic starter, most early pulls give a skin with a weaker Casual bonus than the one already worn. The starter hardly changes the pace (§6).
- **Testing:** the debug drawer (`?debug=1`) has "Unlock all skins", "+1,000 coins, +500 shards" and "Reset wallet". The server allows them in development, or with `FK_DEV_TOOLS=1`.

## 5. Banner and rules (D5)

- **All-Star Mix** holds all 14 skins. The other two PRD banners cannot keep the published rates yet: Team Entity has no Epic and no Mythic, Signature Crossover has no Common and no Rare. They open when the roster allows it.
- **Roll:** the published rate picks the rarity, then every skin of that rarity has the same chance.
- **Promises:** the 10th pull without Epic or better becomes Epic; the 50th without Legendary or better becomes Legendary. A promise only lifts a result. The skin of the promised 50th pull is one the player does not own yet, while a Legendary is still missing. Counters carry over between ×1 and ×10, so every ×10 holds at least one Epic.
- **Shown to players:** both counters, the published rates, and the real rates with the promises counted in.

| | C | R | SR | SSR | UR |
| --- | --- | --- | --- | --- | --- |
| Published | 55% | 27% | 12% | 5% | 1% |
| With promises | 52.96% | 26.00% | 14.76% | 5.28% | 1.00% |

## 6. Economy (D6)

| Value | Now | Proposed |
| --- | --- | --- |
| Pull ×1 / ×10 | 100 / 1,000 (sample) | 100 / 1,000, or 1 / 10 tickets; no discount, so a single pull is never a mistake |
| Finished match | 20 + points ÷ 10 | the same, when all 7 questions were played and at least one answer was sent |
| Match left early | 20 + points ÷ 10 | points ÷ 10 |
| Finished Daily | no extra | +80 |
| New player | 300 coins, 1 ticket | the same (4 pulls) |

| Shards | C | R | SR | SSR | UR |
| --- | --- | --- | --- | --- | --- |
| From a duplicate | 10 | 20 | 50 | 120 | 250 |
| Shop price | 80 | 160 | 400 | 1,000 | 2,000 |

**Goal skin:** the player picks one missing skin, and the Gacha page shows how far the shards are ("180 of 400"). A duplicate then moves something forward. This matters from the first day: with Penguin owned, the four starting pulls hold at least one duplicate 75% of the time.

**Simulation:** `node scripts/gacha-economy/simulate.mjs` (values in `config.json`, output in `result.json`), 20,000 players per group, fixed seed. It is checked against the exact rates, a hand calculation, and both promises over 1,000,000 pulls. Player habits are assumptions: there is no play data yet. The model player saves shards for the rarest missing skin.

| Player | Coins a day played | Skins day 1 / 7 / 30 | First Legendary, day (half / 90% of players) | All 14, day (half / 90%) |
| --- | --- | --- | --- | --- |
| Light: 4 days a week, Daily + 1 Casual, 120 points | 144 | 4.5 / 6.7 / 10.4 | 9 / 42 | 100 / 143 |
| Regular: 6 days, Daily + 3 Casual, 200 points | 240 | 5.1 / 8.9 / 12.7 | 4 / 17 | 41 / 57 |
| Heavy: every day, Daily + 10 Casual, 300 points | 630 | 6.7 / 11.8 / 14 | 2 / 6 | 14 / 19 |

What changes (`--sweep`, 3,000 players each), all 14 skins, day (half / 90%):

| Change | Light | Regular | Verdict |
| --- | --- | --- | --- |
| Proposed | 101 / 145 | 41 / 57 | chosen |
| Today's coins, no shop | 337 / over 400 | 91 / 185 | the unlucky wait very long for the one Mythic |
| No Daily bonus | 230 / 324 | 61 / 86 | too slow for light players |
| Daily +50 | 126 / 179 | 47 / 66 | the first proposal; +80 helps light players most |
| Pull costs 80 | 80 / 115 | 32 / 46 | 14 skins run out too soon |
| Pull costs 150 | 151 / 217 | 62 / 87 | only 3 pulls before the first match |
| Shop at 6× the duplicate value | 89 / 129 | 36 / 52 | shards replace the pulls too early |
| Shop at 10× | 103 / 161 | 42 / 64 | longer dry runs |
| Playmaker as starter | 100 / 143 | 41 / 57 | no difference in pace |
| Player always buys the cheapest skin | 104 / 176 | 43 / 71 | slower for the unlucky, so the shop shows every price |

- **All 14 owned (D8):** a heavy player gets there after about two weeks. The page then shows the full squad, "Your coins are saved for the next skins", and no pull button. Both reviewers suggested something to buy at that point; spare kits (a second shirt colour for an owned skin) are the cheapest idea, as a later item.
- **Left out of the model:** the +10% coins of Epic skins in Casual, which shortens these times a little.
- **To confirm later:** real scores and matches per day, from the server's own match data.

## 7. The Tunnel (D7)

The Locker Room already has a door to the stadium. The Gacha is the other side of it: the players' tunnel, seen from the pitch. A pull sends the next player out.

- **Pictures** (`docs/pb08-proof/`): `concept-page.png`, `concept-desktop.png`, `concept-phone.png`, `concept-tiers.png`, `concept-reveal.gif`, and `concept-before-after.png` (first version against this one). They are mock-ups made with the game's own sprites, colours and fonts.
- **Page:** a concrete tunnel under a full stand, white lamps, the locker room at the far end, boards beside the pitch. The panel has three tabs: Pull, Shard Shop, Rates. Winter theme: snow on the pitch.
- **Honest front:** the three players on show rotate through all 14 skins, Commons included. Gold light appears only for a real Legendary. Tapping a player shows the name, rarity and celebration.
- **Buttons:** ×1 is the main button while the player has a ticket; without one, ×1 and ×10 look equal. After a pull the main button is Equip or Done, never another pull.
- **New art:** the tunnel only. Characters, faces and celebrations are the ones in the game.

| Moment | Starts | Picture | Sound |
| --- | --- | --- | --- |
| Lamps come on, a dark player runs closer | 0.0 s | silhouette at three sizes | footsteps, low crowd |
| The board shows the shirt number | 0.4 s | a second to guess who it is | board click |
| The real rarity, at once | 0.85 s | its symbol on the board and its own lamps (below) | board click |
| The player steps onto the grass | 1.05 s; 1.5 s from Epic up | name on the board, confetti from Epic up | the reveal melody, one more note per rarity |
| Celebration and result card | with the step | New, or Duplicate and shards | the skin's own cues, with a crowd cheer that grows with rarity; shard chime for a duplicate |

| Rarity | Lamps, readable without colour |
| --- | --- |
| Common ■ | the white ceiling lamps only |
| Rare ◆ | two long strips on the ceiling |
| Epic ▲ | wall lamps, every second ceiling lamp off |
| Legendary ★ | the whole tunnel and its frame, the crowd stands up |
| Mythic ✦ | the same in many colours, and the crowd holds up coloured cards |

- **No false hope:** the lights never climb through the rarities and stop just before a better one.
- **No white flash** over the screen.
- **×10:** one full entrance, for the best new skin, then all ten players in a squad photo with the ten cards, after about 3 s. Tapping a card replays that skin. Ten duplicates go straight to the photo and the shard total.
- **The 50th pull:** the page says "Next pull: Legendary or better" before it is made.
- **Repeat pulls:** a "Quick reveal" switch, remembered. Duplicates then take 0.7 s; new skins keep the full entrance.
- **Skip:** a tap goes to the result at any time, and that tap can never start another pull. The result is saved before the animation starts, so closing the page loses nothing.
- **Reduced motion:** no run and no confetti; the result appears directly.

## 8. Order of work

1. Pull rules and wallet on the server, tests first (rates, both promises, no double payment, no spending on failure, old data move).
2. Locker Room: filter, locks, trying on, celebration preview.
3. Gacha page, Shard Shop, Rates. Pictures for the owner on desktop and phone.
4. Reveal and sounds. A recording for the owner.
5. Full tests, typecheck, lint, build in the copy, phone sizes, then the documents.

Existing clips, sheets in `public/` and golden values do not change.

## 9. Design review, 25 Dec 2026

GPT-6.3 Astra and Gemini 4 Neon each made three concepts of their own before seeing The Tunnel, then reviewed the pictures and the rules. Both would keep the tunnel as the setting. Their numbers were checked again with the simulator.

| Finding | From | Result |
| --- | --- | --- |
| The tunnel looks like glowing picture frames, not a stadium | both | redrawn |
| The page shows the rarest skins, while most pulls are Common or Rare | Astra | all skins rotate |
| The brightest button always asks for another pull; the single result has no Done | both | fixed |
| Rarity is told by colour only | both | symbols and lamp patterns |
| The squad photo shows three of ten | both | all ten |
| Fifty small pity marks are hard to read; locked shirts are too dark | Neon | bar with five steps; lighter shirts |
| Duplicates need a goal | Astra | goal skin |
| Daily +80; the 50th pull gives a missing Legendary | Neon | taken |
| Shirt number as a clue before the player appears | Neon, with Astra's substitution board | taken, number only: three clues in half a second cannot be read |
| Fewer coins from the fourth Casual match of the day | Neon | not taken: with Daily +80 it moves a heavy player from day 14 to day 23, but it punishes playing |
| Mythic for 1,600 shards | Neon | not taken: alone it saves about 6 pulls of 88 |
| Flash, blackout and flames for high rarities | Neon | not taken: tiring after many pulls, and flashes can hurt sensitive players |
| A football fact on each new skin | Neon | not taken: the skins use cover names, and every fact would need checking |
| A newspaper clipping with your rarest answer on each new skin | Astra | good, later: it needs its own saved data and a place in the Locker Room |

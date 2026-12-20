# PB03a independent fact audit for B05 (stadiums) and B06 (tournaments)

| Field | Value |
| --- | --- |
| Batches | B05 `pb03a-B05.json` (10 prompts), B06 `pb03a-B06.json` (10 prompts) |
| Drafter | codex/gpt-6.2-sol (drafted 2026-12-18) |
| Auditor | claude-opus-5-5 (a different model from the drafter) |
| Audit date | 2026-12-18 |
| Status | DRAFT audit log. Nothing in this file has been merged into `src/data/trivia/*` |

## Method

1. For each prompt, I rebuilt the answer set from organizer records (FIFA, UEFA, CONMEBOL) before reading the draft's list. I then cross-checked it against RSSSF, a match-by-match archive, wherever one was available. For each venue, I confirmed that it actually staged a match, not only that it was named on a list. For each knockout round, I confirmed the ties as they were played.
2. I diffed my set against the draft and looked for omissions, extras, spellings, hints, cutoff wording and ambiguous phrasing.
3. Alias check: I ran a vitest script that uses the real `normalizeFootballText` from `src/engine/match/normalize.ts`. It ran against `src/data/trivia/entities.json` and every `newEntities` array in B01–B09. It checks four things:
   - normalized-key ownership within each category
   - new entities that already exist in the catalog
   - answer aliases that are missing from their entity
   - duplicate new entities across batches

   I reran it after every correction.
4. I compared each prompt with the existing stadium and tournament prompts in `src/data/trivia/prompts.json`:
   - `prompt-wc-final-stadiums`
   - `prompt-euro-final-stadiums`
   - `prompt-ucl-final-stadiums-2010s`
   - `prompt-uefa-cup-europa-league`
   - `prompt-club-world-cup`

   None of the 20 draft prompts duplicates an existing answer set.
5. Rarity tiers and seed pick counts are editorial placeholders. They are out of scope for this fact audit.

## Merge notes

### A. Catalog alias additions for B05 (5 aliases on 4 existing entities)

B05 answer rows carry these aliases, but the existing catalog entities in `src/data/trivia/entities.json` don't have them yet. The drafter flagged the first 4. The auditor added the 5th (`Johan Cruijff Arena`, UEFA's EURO 2020 spelling). Add them to the catalog entity at merge. None of them collides with another stadium key after normalization (checked with `normalizeFootballText`).

| Catalog entity id | Alias to add | Used by |
| --- | --- | --- |
| `stadium-allianz-arena` | `FIFA World Cup Stadium Munich` | `prompt-wc-2006-stadiums` |
| `stadium-allianz-arena` | `Football Arena Munich` | `prompt-euro-2020-stadiums` |
| `stadium-signal-iduna-park` | `FIFA World Cup Stadium Dortmund` | `prompt-wc-2006-stadiums` |
| `stadium-soccer-city` | `Soccer City Stadium` | `prompt-wc-2010-stadiums` |
| `stadium-johan-cruyff-arena` | `Johan Cruijff Arena` | `prompt-euro-2020-stadiums` (auditor addition) |

Existing production answer rows that use these entities and may need the same aliases if the integrity suite requires answer and entity aliases to match:

- `prompt-ucl-final-stadiums-2010s` → Allianz Arena
- `prompt-wc-final-stadiums` → Soccer City

The entity id for the Hamilton ground changed from `stadium-fmg-stadium-waikato` to `stadium-waikato-stadium`, with canonical name `Waikato Stadium`. No other draft references the old id.

### B. B06 entities duplicated in other batch drafts (6)

Keep one entity id for each and take the union of aliases. Use the B06 subtitle, because B07 omits subtitles. After taking the union, rerun the normalized-key collision check and give every answer row that uses the entity the union alias list.

| Entity id | B06 definition | Other draft definitions | Merged aliases |
| --- | --- | --- | --- |
| `club-malaga` | `Málaga`, aliases [`Málaga CF`], `Spain · Club` | B03 identical | [`Málaga CF`] |
| `club-stade-rennais` | `Stade Rennais`, [`Rennes`], `France · Club` | B03 [`Rennes`, `Stade Rennais FC`]; B07 [`Rennes`], no subtitle | [`Rennes`, `Stade Rennais FC`] |
| `club-sc-braga` | `SC Braga`, [`Braga`], `Portugal · Club` | B07 [`Braga`], no subtitle | [`Braga`] |
| `club-fc-twente` | `FC Twente`, [`Twente`], `Netherlands · Club` | B07 [`Twente`], no subtitle | [`Twente`] |
| `club-cruzeiro` | `Cruzeiro`, [`Cruzeiro EC`], `Brazil · Club` | B07 [], no subtitle | [`Cruzeiro EC`] |
| `club-athletico-paranaense` | `Athletico Paranaense`, [`Club Athletico Paranaense`, `Atlético Paranaense`], `Brazil · Club` | B07 [`Athletico PR`], no subtitle | [`Club Athletico Paranaense`, `Atlético Paranaense`, `Athletico PR`] |

No other B05 or B06 new entity already exists in the catalog. No B05 or B06 name or alias collides, after normalization, with another owner in the same category in the catalog or in any B01–B09 draft.

## Audit rows

| Batch | Prompt id | Drafter | Auditor | Evidence links | Cutoff | Discrepancies | Corrections | Audit date | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B05 | prompt-wc-1994-stadiums | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, World Cup 1994 full details](https://www.rsssf.org/tables/94full.html) (52 match headers); [FIFA, USA-hosted tournaments, USA 1994 section](https://www.fifa.com/en/articles/competitions-tournaments-world-cups-hosted-united-states-usa) (drafter-cited, not re-opened by auditor) | USA 1994 finals, group stage through final | None. Independent set: 9 venues, each with at least one match (Silverdome 4, Rose Bowl 8, Stanford 6, Soldier Field 5, Cotton Bowl 6, Foxboro 6, Giants 7, RFK 5, Citrus Bowl 5). This equals the draft. All hints are `USA` (valid, though they don't tell answers apart). | None | 2026-12-18 | PASS |
| B05 | prompt-wc-1998-stadiums | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, World Cup 1998 full details](https://www.rsssf.org/tables/98full.html) (64 match headers); FIFA 1998 report PDF p.15 (drafter-cited, not re-opened by auditor) | France 1998 finals, group stage through final | None. Independent set: 10 venues, the same as the draft. RSSSF quirks, resolved from the page's own data. On that page, St-Denis, St-Étienne and Nantes each have exactly one named venue. The 10 named venues (62 headers) plus the 2 unnamed or variant headers account for all 64 matches. So BEL–NED on 13 Jun, headed "St.Denis, Stade de Paris", is the St-Denis venue (Stade de France). HOL–MEX on 25 Jun, headed only "St.Etienne", is Geoffroy-Guichard. The Nantes venue appears as "Stade Atlantique" and is La Beaujoire, the draft's only Nantes ground. "Le Chaudron" is a nickname but an established one, and it doesn't collide. | None | 2026-12-18 | PASS |
| B05 | prompt-wc-2002-stadiums | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, World Cup 2002 full details](https://www.rsssf.org/tables/2002full.html) (64 matches; per-venue counts sum to 64); FIFA 2002 report PDF p.109 (drafter-cited, not re-opened by auditor) | Korea/Japan 2002 finals, group stage through final | None in membership. Independent set: 20 venues (10 in Korea, 10 in Japan), the same as the draft. RSSSF uses "Kashima Stadium" for the Ibaraki ground, and the draft lacked that alias. | Added alias `Kashima Stadium` to `Ibaraki Prefectural Kashima Soccer Stadium` (answer and new entity). Re-ran the collision check: clean. | 2026-12-18 | PASS-WITH-CORRECTIONS |
| B05 | prompt-wc-2006-stadiums | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, World Cup 2006 full details](https://www.rsssf.org/tables/2006full.html); [StadiumDB, FIFA World Cup Stadium Hamburg](https://stadiumdb.com/tournaments/world_cup/2006/fifa_world_cup_stadium_hamburg) (AOL Arena naming, 2001–07; seen via search result, used for an alias only, not membership) | Germany 2006 finals, group stage through final | None in membership. Independent set: 12 venues, the same as the draft. RSSSF uses "FIFA World Cup Stadium" for 7 cities, and the draft's FIFA-designation canonicals match. Hamburg's 2006 club and commercial name, "AOL Arena", was missing. Note: canonical style is mixed, with FIFA designations for 5 grounds and club names for the others. That is acceptable and the tournament-era names are kept. | Added alias `AOL Arena` to `FIFA World Cup Stadium Hamburg` (answer and entity). Re-ran the collision check: clean. Catalog alias additions for Allianz Arena and Signal Iduna Park: see Merge notes A. | 2026-12-18 | PASS-WITH-CORRECTIONS |
| B05 | prompt-wc-2010-stadiums | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, World Cup 2010 full details](https://www.rsssf.org/tables/2010full.html); [FIFA, 2010 results](https://www.fifa.com/en/tournaments/mens/worldcup/south-africa-2010/scores-fixtures) (seen via search result only, not opened) | South Africa 2010 finals, group stage through final | None in membership. Independent set: 10 venues, the same as the draft. RSSSF gives the tournament-era sponsor names "Coca-Cola Park (Ellis Park)" and "Vodacom Park (Free State Stadium)", which the draft lacked. Port Elizabeth: RSSSF uses "Nelson Mandela Bay Stadium". The canonical stays "Port Elizabeth Stadium" because both names are accepted. | Added `Coca-Cola Park` to `Ellis Park Stadium` and `Vodacom Park` to `Free State Stadium` (answer and entity). Re-ran the collision check: clean. Catalog alias addition for Soccer City: see Merge notes A. | 2026-12-18 | PASS-WITH-CORRECTIONS |
| B05 | prompt-wc-2014-stadiums | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, World Cup 2014 full details](https://www.rsssf.org/tables/2014full.html); FIFA 2014 report PDF p.154 (drafter-cited, not re-opened by auditor) | Brazil 2014 finals, group stage through final | None. Independent set: 12 venues, the same as the draft. All RSSSF short names (Mineirão, Mané Garrincha, Arena Pantanal, Arena da Baixada, Castelão, Arena da Amazônia, Arena das Dunas, Beira-Rio, Maracanã, Fonte Nova, Arena Pernambuco, Arena Corinthians) are covered by the canonical name or an alias. | None | 2026-12-18 | PASS |
| B05 | prompt-wc-2018-stadiums | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, World Cup 2018 full details](https://www.rsssf.org/tables/2018full.html); FIFA venue pages (drafter-cited, not re-opened by auditor) | Russia 2018 finals, group stage through final | None. Independent set: 12 venues in 11 cities, with two in Moscow. The same as the draft. Transliteration variants such as "Mordoviya" and "Kosmos Arena" are left to fuzzy matching. | None | 2026-12-18 | PASS |
| B05 | prompt-wwc-2023-stadiums | codex/gpt-6.2-sol | claude-opus-5-5 | [FIFA, WWC 2023 host cities and stadiums announced](https://inside.fifa.com/en/tournaments/womens/womensworldcup/australia-new-zealand2023/media-releases/fifa-women-s-world-cup-2023tm-host-cities-and-stadiums-announced); [RSSSF, Women's World Cup 2023](https://www.rsssf.org/tablesw/wwc2023f.html) (64 match headers) | Australia & New Zealand 2023 finals, group stage through final | Membership: none. Independent set: 10 FIFA venues, the same as the draft. Naming: FIFA's tournament name for the Hamilton ground is "Waikato Stadium". The draft used the commercial name "FMG Stadium Waikato" as canonical, unlike its other FIFA-name canonicals (Dunedin Stadium, Perth Rectangular Stadium, and so on). Actual match use: RSSSF headers name the Sydney grounds (Stadium Australia 5, Football Stadium 6) and give the other venues by city: Auckland 9, Wellington 9, Brisbane 8, Dunedin 6, Melbourne 6, Hamilton 5, Perth 5, Adelaide 5. That totals 64. FIFA's list has exactly one stadium in each of those cities, so all 10 venues hosted matches. | Canonical changed to `Waikato Stadium`, with alias `FMG Stadium Waikato`. Entity id changed from `stadium-fmg-stadium-waikato` to `stadium-waikato-stadium` (new entity, so no production id changes). Added the RSSSF evidence entry to the prompt's `evidence`. Re-ran the collision check: clean. | 2026-12-18 | PASS-WITH-CORRECTIONS |
| B05 | prompt-euro-2016-stadiums | codex/gpt-6.2-sol | claude-opus-5-5 | [UEFA, EURO 2016 venues](https://www.uefa.com/uefaeuro/history/news/0253-0d80bd7df043-99290da7d318-1000--uefa-euro-2016-venues/); [RSSSF, EURO 2016](https://www.rsssf.org/tables/2016e.html) (match venues) | France 2016 finals, group stage through final | None. Independent set: 10 venues, the same as the draft. UEFA names "Stade Bollaert-Delelis" and "Stadium de Toulouse" are present as aliases. | None | 2026-12-18 | PASS |
| B05 | prompt-euro-2020-stadiums | codex/gpt-6.2-sol | claude-opus-5-5 | [UEFA, EURO 2020 matches by venue](https://www.uefa.com/uefaeuro/history/news/0257-0e1aacb02802-5bcf2514fb6c-1000--euro-2020-matches-by-venue/) (11 venues, 51 matches); [UEFA, venue changes, 23 Apr 2021](https://www.uefa.com/uefaeuro/history/news/0268-121bd0ae284c-5eb07e353cca-1000--venue-changes-announced-for-some-uefa-euro-2020-matches/); [RSSSF, EURO 2021](https://www.rsssf.org/tables/2020e.html) | EURO 2020 finals as played in 2021 | None in membership. Independent set: 11 venues, the same as the draft. Cutoff note verified: Bilbao's 4 matches went to La Cartuja (Seville). Dublin's 3 Group E matches went to Saint Petersburg and its round-of-16 match to Wembley. UEFA spells the Amsterdam venue "Johan Cruijff ArenA", a spelling the normalizer does not fold to "Cruyff". | Added `Johan Cruijff Arena` to the answer aliases of `Johan Cruyff Arena`. This needs a 5th catalog alias addition (Merge notes A). Re-ran the collision check: clean. | 2026-12-18 | PASS-WITH-CORRECTIONS |
| B06 | prompt-ucl-2004-05-round-of-16 | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, European club cups 2004/05](https://www.rsssf.org/ec/ec200405.html) (1/8 finals, 22 Feb and 9 Mar 2005); UEFA PDF and season matches page (drafter-cited, not re-opened by auditor) | 2004/05 first knockout round, 8 ties | Membership: none. Independent set of ties: Real Madrid–Juventus, Porto–Inter, Barcelona–Chelsea, Werder Bremen–Lyon, Liverpool–Leverkusen, PSV–Monaco, Man United–Milan, Bayern–Arsenal. 16 clubs, the same as the draft. Hint: AS Monaco was the only answer in the prompt with `hintEra: "2004/05"`. The other 15 answers use `hintCountry`, so the field was inconsistent with its siblings, and the value only restated the question's season. | Replaced it with `hintCountry: "France"`, following the catalog subtitle of `club-as-monaco` (`France · Club`): the club plays in the French league system. No production answer row sets a hint for AS Monaco, and there is no precedent for clubs in another country's league. If the editor prefers the club's own country, `Monaco` is the alternative, but it would give the answer away. Re-ran the collision check: clean. | 2026-12-18 | PASS-WITH-CORRECTIONS |
| B06 | prompt-ucl-2012-13-quarter-finals | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, European club cups 2012/13](https://www.rsssf.org/ec/ec201213.html) (QF, 2–10 Apr 2013); UEFA draw PDF and technical report (drafter-cited, not re-opened by auditor) | 2012/13 QF, April 2013 | None. Independent set of ties: Bayern–Juventus, PSG–Barcelona, Málaga–Dortmund, Real Madrid–Galatasaray. 8 clubs, the same as the draft. Cutoff "April 2013" verified. `club-malaga` is duplicated in B03: see Merge notes B. | None | 2026-12-18 | PASS |
| B06 | prompt-ucl-2023-24-round-of-16 | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, European club cups 2023/24](https://www.rsssf.org/ec/ec202324.html) (1/8 finals, 13 Feb to 13 Mar 2024); UEFA results and draw pages (drafter-cited, not re-opened by auditor) | 2023/24 R16, Feb–Mar 2024 | None. Independent set of ties: Copenhagen–Man City, Leipzig–Real Madrid, PSG–Real Sociedad, Lazio–Bayern, Inter–Atlético, PSV–Dortmund, Porto–Arsenal, Napoli–Barcelona. 16 clubs, the same as the draft. Cutoff verified. | None | 2026-12-18 | PASS |
| B06 | prompt-uel-2010-11-quarter-finals | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, European club cups 2010/11](https://www.rsssf.org/ec/ec201011.html) (UEL QF, 7 and 14 Apr 2011); UEFA PDF p.32 (drafter-cited, not re-opened by auditor) | 2010/11 UEL QF, April 2011 | None. Independent set of ties: Benfica–PSV, Dynamo Kyiv–Braga, Porto–Spartak Moskva, Villarreal–Twente. 8 clubs, the same as the draft. `club-sc-braga` and `club-fc-twente` are duplicated in B07: see Merge notes B. | None | 2026-12-18 | PASS |
| B06 | prompt-uel-2018-19-round-of-16 | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, European club cups 2018/19](https://www.rsssf.org/ec/ec201819.html) (UEL 1/8 finals, 7 and 14 Mar 2019); UEFA PDF p.26 (drafter-cited, not re-opened by auditor) | 2018/19 UEL R16, March 2019 | None. Independent set of ties: Rennes–Arsenal, Chelsea–Dynamo Kyiv, Dinamo Zagreb–Benfica, Eintracht–Inter, Zenit–Villarreal, Napoli–Salzburg, Sevilla–Slavia Praha, Valencia–Krasnodar. 16 clubs, the same as the draft. `club-stade-rennais` is duplicated in B03 and B07: see Merge notes B. | None | 2026-12-18 | PASS |
| B06 | prompt-uecl-2021-22-quarter-finals | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, European club cups 2021/22](https://www.rsssf.org/ec/ec202122.html) (Conference League QF, 7 and 14 Apr 2022); UEFA results PDF p.59 (drafter-cited, not re-opened by auditor) | 2021/22 UECL QF, April 2022 | None. Independent set of ties: Feyenoord–Slavia Praha, Bodø/Glimt–Roma, Leicester–PSV, Marseille–PAOK. 8 clubs, the same as the draft. | None | 2026-12-18 | PASS |
| B06 | prompt-uwcl-2022-23-quarter-finals | codex/gpt-6.2-sol | claude-opus-5-5 | [UEFA, UWCL QF draw](https://www.uefa.com/womenschampionsleague/news/027e-174790ebff24-cf4a873a02e8-1000--women-s-champions-league-quarter-finals-lyon-chelsea-paris/); UEFA match pages [Arsenal–Bayern](https://www.uefa.com/womenschampionsleague/match/2037522--arsenal-vs-bayern/), [Barcelona–Roma](https://www.uefa.com/womenschampionsleague/match/2037524--barcelona-vs-roma/), [Chelsea–Lyon](https://www.uefa.com/womenschampionsleague/match/2037523--chelsea-vs-lyon/), [Wolfsburg–Paris](https://www.uefa.com/womenschampionsleague/match/2037525--wolfsburg-vs-paris/) | 2022/23 UWCL QF, March 2023 | None. Independent set of ties: Bayern–Arsenal, Roma–Barcelona, Lyon–Chelsea, PSG–Wolfsburg, all played (second legs confirmed on UEFA match pages, e.g. Arsenal–Bayern on 29 Mar 2023). 8 clubs, the same as the draft. Limitation: the RSSSF women's page returned 404, so this rests on UEFA alone. Note: UEFA now labels Lyon's women's side "OL Lyonnes". The existing `Lyon` alias covers it, so it isn't added. | None | 2026-12-18 | PASS |
| B06 | prompt-libertadores-2019-round-of-16 | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, Copa Libertadores 2019](https://www.rsssf.org/sacups/copa2019.html) ("Second Round", 23 Jul to 1 Aug 2019); [CONMEBOL Memoria 2019](https://cdn.conmebol.com/wp-content/uploads/2020/04/72Congreso-Memoria-2019.pdf#page=18) (drafter-cited, not re-opened by auditor) | 2019 Libertadores R16, 23 Jul to 1 Aug | Membership: none. Independent set of ties: River–Cruzeiro, Godoy Cruz–Palmeiras, LDU–Olimpia, Nacional (Montevideo)–Internacional, San Lorenzo–Cerro Porteño, Athletico Paranaense–Boca, Emelec–Flamengo, Grêmio–Libertad. 16 clubs, the same as the draft. Cutoff dates verified. Evidence: the draft relied on X/Twitter posts and images, which the guide does not accept on their own. Aliases `Nacional` and `Olimpia` are generic but have no same-category owner in the catalog or any draft (note only). | Added the RSSSF evidence entry to the prompt's `evidence`. | 2026-12-18 | PASS-WITH-CORRECTIONS |
| B06 | prompt-sudamericana-2023-quarter-finals | codex/gpt-6.2-sol | claude-opus-5-5 | [RSSSF, Copa Sudamericana 2023](https://www.rsssf.org/sacups/sudamcup2023.html) (Quarterfinals, 22–31 Aug 2023) | 2023 Sudamericana QF, August 2023 | Membership: none. Independent set of ties: Corinthians–Estudiantes LP, Botafogo–Defensa y Justicia, América-MG–Fortaleza, LDU Quito–São Paulo. 8 clubs, the same as the draft. Cutoff verified. Evidence: the draft relied on X/Twitter and YouTube. The conmebol.com news pages returned 403 or redirected for the auditor. Alias `Defensa` is generic but uncontested (note only). | Added the RSSSF evidence entry to the prompt's `evidence`. | 2026-12-18 | PASS-WITH-CORRECTIONS |
| B06 | prompt-club-world-cup-2025-round-of-16 | codex/gpt-6.2-sol | claude-opus-5-5 | [FIFA, Club World Cup 2025 knockout stage match results](https://www.fifa.com/en/tournaments/mens/club-world-cup/usa-2025/articles/knockout-stage-bracket-play-offs-match-schedule) (rendered in a browser, published 9 Jul 2025) | USA 2025 R16, matches 49–56 | None. Independent set from FIFA: M49 Palmeiras–Botafogo, M50 Benfica–Chelsea, M51 PSG–Inter Miami, M52 Flamengo–Bayern, M53 Inter–Fluminense, M54 Man City–Al Hilal, M55 Real Madrid–Juventus, M56 Dortmund–Monterrey. 16 clubs, the same as the draft. Match numbering 49–56 verified. The `Inter` alias belongs to Inter Milan; Inter Miami is reached by its full name (acceptable). | None | 2026-12-18 | PASS |

## Summary

| Batch | PASS | PASS-WITH-CORRECTIONS | HOLD |
| --- | ---: | ---: | ---: |
| B05 | 5 | 5 | 0 |
| B06 | 7 | 3 | 0 |

- No omissions or extras in any of the 20 answer sets. I rebuilt every set independently and it matched the draft's membership exactly.
- Corrections were limited to aliases, one canonical name, one hint and evidence quality. Every correction was re-checked with the collision script using the real normalizer. No new collisions.
- These sets still rest on one organizer or archive source each, with no second independent source:
  - UWCL 2022/23, UEFA only
  - Sudamericana 2023, RSSSF only, because CONMEBOL news pages returned 403

  Each source is a complete, dated record, so I don't consider this grounds for HOLD.
- Editorial note: single-host stadium prompts (1994, 1998, 2006, 2010, 2014, 2018, EURO 2016) give every answer the same `hintCountry`. The hints are valid but don't tell answers apart. A city-level hint would need a schema decision, so it is not a fact error.
- Not in scope: rarity tiers and seed pick counts, which are editorial placeholders. Also not in scope: `verifiedAt` and `sourceNote`, which are written at production merge.

## Correction re-audit

Reviewed on 2026-12-18 by `codex/gpt-6.3-astra`. Each row covers the correction by `claude-opus-5-5` to the original audit above.

| Batch | Prompt | Evidence | Finding | Verdict |
| --- | --- | --- | --- | --- |
| B05 | prompt-wc-2002-stadiums | [www.rsssf.org](https://www.rsssf.org/tables/2002full.html) | Ibaraki match headers use Kashima Stadium, including 5 June. | PASS |
| B05 | prompt-wc-2006-stadiums | [media.dfl.de](https://media.dfl.de/sites/2/2018/11/BL_Report_2006.pdf#page=81) | The DFL 2006 report, Hamburg venue profile, p. 81, gives AOL Arena. | PASS |
| B05 | prompt-wc-2010-stadiums | [www.rsssf.org](https://www.rsssf.org/tables/2010full.html) | Johannesburg and Bloemfontein headers pair Coca-Cola Park with Ellis Park and Vodacom Park with Free State Stadium. | PASS |
| B05 | prompt-wwc-2023-stadiums | [inside.fifa.com](https://inside.fifa.com/tournaments/womens/womensworldcup/australia-new-zealand2023/news/waikato-stadium) [fmgstadiumwaikato.co.nz](https://fmgstadiumwaikato.co.nz/about) [www.rsssf.org](https://www.rsssf.org/tablesw/wwc2023f.html) | FIFA names Waikato Stadium in Hamilton. The operator uses FMG Stadium Waikato. Five Hamilton match rows support the new stadium-waikato-stadium entry. | PASS |
| B05 | prompt-euro-2020-stadiums | [www.uefa.com](https://www.uefa.com/news-media/news/0257-0e1aacb02802-5bcf2514fb6c-1000--uefaeuro2020-matches-by-venue/) | UEFA lists Johan Cruijff ArenA for Amsterdam. The alternate spelling is needed alongside Cruyff. | PASS |
| B06 | prompt-ucl-2004-05-round-of-16 | [www.uefa.com](https://www.uefa.com/nationalassociations/teams/50023--monaco/) | UEFA classifies AS Monaco under FRA. France is the association hint, distinct from the location of the ground. | PASS |
| B06 | prompt-libertadores-2019-round-of-16 | [www.rsssf.org](https://www.rsssf.org/sacups/copa2019.html) | Second Round, 23 July–1 August 2019, eight played ties and 16 clubs. | PASS |
| B06 | prompt-sudamericana-2023-quarter-finals | [www.rsssf.org](https://www.rsssf.org/sacups/sudamcup2023.html) | Quarterfinals, 22–31 August 2023, four played ties and eight clubs. | PASS |

# PB03a independent fact audit — B01, B02, B03

**DRAFT / UNVERIFIED until merge.** This log covers the independent audit (curation guide, Batch workflow step 3) of `pb03a-B01.json`, `pb03a-B02.json` and `pb03a-B03.json`.

- Drafter: `codex/gpt-6.2-sol` (all `status: "draft"` prompts)
- Auditor: `claude-opus-5-5`
- Audit date: 2026-12-18 (all evidence accessed 2026-12-18)
- Method: each answer set was reconstructed from the organizer's machine-readable record or official PDF **before** comparing with the draft. Membership, spelling, cutoff wording, hints and aliases were then checked. Alias collisions were tested with `normalizeFootballText` (a copy of `src/engine/match/normalize.ts`, run under Node 22 strip-types) against `src/data/trivia/entities.json`, production answer aliases, and the `newEntities` of all nine draft batches.
- Verdict key: **PASS**, **PASS-WITH-CORRECTIONS** (corrections applied in the draft file), **HOLD** (stays outside production).

Evidence URLs used by the auditor (abbreviated below):

- `FIFA-LU(c,s,st,m)` = `https://api.fifa.com/api/v3/live/football/{c}/{s}/{st}/{m}?language=en` (lineup `Status` 1 = starter, 2 = substitute)
- `FIFA-CAL(c,s)` = `https://api.fifa.com/api/v3/calendar/matches?idCompetition={c}&idSeason={s}&count=500&language=en` (filtered by `StageName`)
- `UEFA-LU(id)` = `https://match.uefa.com/v5/matches/{id}/lineups` (`field` array = starting XI)
- `UEFA-MATCHES(from,to)` = `https://match.uefa.com/v5/matches?fromDate={from}&toDate={to}&limit=100&order=ASC`
- `PL(cs)` = `https://footballapi.pulselive.com/football/standings?compSeasons={cs}&altIds=true`
- `SA(id)` = `https://api-sdp.legaseriea.it/v1/serie-a/football/seasons/serie-a%3A%3AFootball_Season%3A%3A{id}/standings/overall?locale=it-IT`

## Audit rows

| Batch | Prompt id | Drafter | Auditor | Evidence (auditor reconstruction) | Cutoff checked | Discrepancies | Corrections | Audit date | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B01 | prompt-argentina-2022-final-xi | codex/gpt-6.2-sol | claude-opus-5-5 | FIFA-LU(17,255711,285077,400128145): Argentina Status-1 players | Final 18 Dec 2022, starting XI only. Matches. | None. All 11 starters match (E. Martínez, Tagliafico, Romero, Otamendi, Molina, De Paul, Mac Allister, E. Fernández, J. Álvarez, Messi, Di María). | None | 2026-12-18 | PASS |
| B01 | prompt-france-2018-final-xi | codex/gpt-6.2-sol | claude-opus-5-5 | FIFA-LU(17,254645,275101,300331552) | Final 15 Jul 2018. Matches. | None. 11/11 (Lloris, Pavard, Varane, Umtiti, L. Hernández, Pogba, Griezmann, Mbappé, Kanté, Matuidi, Giroud). | None | 2026-12-18 | PASS |
| B01 | prompt-germany-2014-final-xi | codex/gpt-6.2-sol | claude-opus-5-5 | FIFA-LU(17,251164,255959,300186501) | Final 13 Jul 2014. Matches. | None. 11/11, including Kramer as a starter (Khedira absent from the XI). | None | 2026-12-18 | PASS |
| B01 | prompt-spain-2010-final-xi | codex/gpt-6.2-sol | claude-opus-5-5 | FIFA-LU(17,249715,249721,300061509) | Final 11 Jul 2010. Matches. | None. 11/11 (Casillas, Piqué, Puyol, Capdevila, Ramos, Iniesta, Xavi, Xabi Alonso, Busquets, Villa, Pedro). | None | 2026-12-18 | PASS |
| B01 | prompt-japan-2011-womens-world-cup-final-xi | codex/gpt-6.2-sol | claude-opus-5-5 | FIFA-LU(103,251475,255989,300144437) | Final 17 Jul 2011. Matches. | None. 11/11 (Kaihori, Kinga, Iwashimizu, Kumagai, Sameshima, Sakaguchi, Ando, Miyama, Kawasumi, Sawa, Ohno). | None | 2026-12-18 | PASS |
| B01 | prompt-usa-2019-womens-world-cup-final-xi | codex/gpt-6.2-sol | claude-opus-5-5 | FIFA-LU(103,278513,278517,300438259) | Final 7 Jul 2019. Matches. | None. 11/11 (Naeher, Sauerbrunn, O'Hara, Dahlkemper, Dunn, S. Mewis, Ertz, Lavelle, Morgan, Rapinoe, Heath). | None | 2026-12-18 | PASS |
| B01 | prompt-italy-euro-2020-final-xi | codex/gpt-6.2-sol | claude-opus-5-5 | UEFA-LU(2024491) | Final 11 Jul 2021 (edition label EURO 2020). Matches. | None. 11/11. UEFA lists no. 13 as "Emerson", so the draft canonical "Emerson Palmieri" plus alias "Emerson" is fine. | None | 2026-12-18 | PASS |
| B01 | prompt-portugal-euro-2016-final-xi | codex/gpt-6.2-sol | claude-opus-5-5 | UEFA-LU(2017907) | Final 10 Jul 2016. Matches. | None. 11/11. Éder (scorer) was correctly excluded as a substitute. | None | 2026-12-18 | PASS |
| B01 | prompt-liverpool-2005-champions-league-final-xi | codex/gpt-6.2-sol | claude-opus-5-5 | UEFA Full Time Report, Final 25 May 2005, p.1 (`https://www.uefa.com/newsfiles/UCL/2004/1086988_FR.pdf`). The UEFA lineup API has no data for this match. | Final 25 May 2005. Matches. | None. 11/11 (Dudek, Finnan, Hyypiä, Baroš, Riise, Kewell, Gerrard, Luis García, Xabi Alonso, Traoré, Carragher). Hamann and Šmicer correctly excluded. | None | 2026-12-18 | PASS |
| B01 | prompt-barcelona-2011-champions-league-final-xi | codex/gpt-6.2-sol | claude-opus-5-5 | UEFA-LU(2003352) | Final 28 May 2011. Matches. | None. 11/11 (Valdés, Dani Alves, Piqué, Xavi, Villa, Iniesta, Messi, Mascherano, Busquets, Pedro, Abidal). | None | 2026-12-18 | PASS |
| B02 | prompt-2018-world-cup-round-of-16 | codex/gpt-6.2-sol | claude-opus-5-5 | FIFA-CAL(17,254645), stage "Round of 16" (idStage 275093), 8 matches | 30 Jun–3 Jul 2018. Matches. | None. 16/16. | None | 2026-12-18 | PASS |
| B02 | prompt-2014-world-cup-quarter-finals | codex/gpt-6.2-sol | claude-opus-5-5 | FIFA-CAL(17,251164), stage "Quarter-final" (255953) | 4–5 Jul 2014. Matches. | None. 8/8. | None | 2026-12-18 | PASS |
| B02 | prompt-2002-world-cup-round-of-16 | codex/gpt-6.2-sol | claude-opus-5-5 | FIFA-CAL(17,4395), stage "Round of 16" (5941) | 15–18 Jun 2002. Matches. | None. 16/16. | None | 2026-12-18 | PASS |
| B02 | prompt-1998-world-cup-quarter-finals | codex/gpt-6.2-sol | claude-opus-5-5 | FIFA-CAL(17,1013), stage "Quarter-final" (1025) | 3–4 Jul 1998. Matches. | None. 8/8. Catalog note: Germany's entity alias "West Germany" is accepted here although the 1998 team was unified Germany (see Cross-batch notes §2). | None | 2026-12-18 | PASS |
| B02 | prompt-2023-womens-world-cup-round-of-16 | codex/gpt-6.2-sol | claude-opus-5-5 | FIFA-CAL(103,285026), stage "Round of 16" (285032) | 5–8 Aug 2023. Matches. | None. 16/16. Catalog note: shared country entities accept men's-team nicknames such as USMNT, Three Lions, Socceroos, Samurai Blue, Les Bleus, Super Eagles, Bafana Bafana and Atlas Lions (see §2). | None | 2026-12-18 | PASS |
| B02 | prompt-2019-womens-world-cup-quarter-finals | codex/gpt-6.2-sol | claude-opus-5-5 | FIFA-CAL(103,278513), stage "Quarter-final" (278523) | 27–29 Jun 2019. Matches. | None. 8/8. Same men's-nickname catalog note (§2). | None | 2026-12-18 | PASS |
| B02 | prompt-euro-2024-round-of-16 | codex/gpt-6.2-sol | claude-opus-5-5 | UEFA-MATCHES(2024-06-29,2024-07-02), competition "European Championship", round "Round of 16" | 29 Jun–2 Jul 2024. Matches. | None. 16/16 (UEFA spells it "Türkiye", and the draft's Turkey entity carries that alias). | None | 2026-12-18 | PASS |
| B02 | prompt-womens-euro-2022-quarter-finals | codex/gpt-6.2-sol | claude-opus-5-5 | UEFA-MATCHES(2022-07-20,2022-07-23), competition "European Women's Championship", round "Quarter-finals" | 20–23 Jul 2022. Matches. | None. 8/8. Same men's-nickname catalog note (§2). | None | 2026-12-18 | PASS |
| B02 | prompt-afcon-2023-round-of-16 | codex/gpt-6.2-sol | claude-opus-5-5 | CAF fixture article (draft URL, re-fetched): the 8 pairings and dates 27–30 Jan 2024. Post-round results: see the AFCON note below the table. | 27–30 Jan 2024, edition label "2023". Matches. | None. 16/16. The CAF page is a preview published after the group stage, so it proves entry to the round of 16 but not that the matches were played. | Evidence only: added RSSSF `tables/2023a.html` "Playoff Stage" (all eight results) to `evidence[]`. Answers unchanged. Re-checked: 16/16. | 2026-12-18 | PASS-WITH-CORRECTIONS |
| B02 | prompt-afc-asian-cup-2023-quarter-finals | codex/gpt-6.2-sol | claude-opus-5-5 | AFC, "Reliving Asia's Finest Hour" (AFC Asian Cup Qatar 2023), PDF pp.109–112 | 2–3 Feb 2024, edition label "2023". Matches. | None. 8/8 (Tajikistan, Jordan, Australia, Korea Republic, IR Iran, Japan, Qatar, Uzbekistan). | None | 2026-12-18 | PASS |
| B03 | prompt-premier-league-1995-96-top-ten | codex/gpt-6.2-sol | claude-opus-5-5 | PL(4), 38 played per club | Ranks 1–10. 10th West Ham 51 vs 11th Chelsea 50, no boundary tie. | None. 10/10. Order differs from the draft's tier order, which is editorial and expected. | None | 2026-12-18 | PASS |
| B03 | prompt-premier-league-2003-04-top-ten | codex/gpt-6.2-sol | claude-opus-5-5 | PL(12) | 10th Birmingham 50 vs 11th Middlesbrough 48. | None. 10/10. | None | 2026-12-18 | PASS |
| B03 | prompt-premier-league-2015-16-top-ten | codex/gpt-6.2-sol | claude-opus-5-5 | PL(42) | 10th Chelsea 50 vs 11th Everton 47. | None. 10/10. | None | 2026-12-18 | PASS |
| B03 | prompt-spanish-first-division-2004-05-top-ten | codex/gpt-6.2-sol | claude-opus-5-5 | LaLiga 2004/05 season report PDF p.14 (`https://assets.laliga.com/assets/2019/12/17/originals/f5a25019f324e3a893fb67ae5f9ce41c.pdf#page=14`) | Deportivo, Athletic and Málaga are tied on 51 in places 8–10, all inside the set. 10th Málaga 51 vs 11th Atlético 50. | None. 10/10. | None | 2026-12-18 | PASS |
| B03 | prompt-spanish-first-division-2013-14-top-ten | codex/gpt-6.2-sol | claude-opus-5-5 | `https://memorias.laliga.es/2013-2014/js/ddbb.js`, `data_clasificacion` rows `l:1`, `J:38` | 10th Levante 48 vs 11th Málaga 45. | None. 10/10. | None | 2026-12-18 | PASS |
| B03 | prompt-serie-a-2009-10-top-ten | codex/gpt-6.2-sol | claude-opus-5-5 | SA(2732c5f6964240a5b1969f469f1161e8), season "2009/2010" | 10th Bari 50 vs 11th Fiorentina 47. | None. 10/10. | None | 2026-12-18 | PASS |
| B03 | prompt-serie-a-2022-23-top-ten | codex/gpt-6.2-sol | claude-opus-5-5 | SA(65f4d59dedbb43b68197b0ff0529fa21), season "2022/2023" | "After sanctions" wording is correct. Juventus is 7th on 62 after the 10-point deduction and would be inside the top 10 either way. 10th Torino 53 vs 11th Monza 52. | None. 10/10. | None | 2026-12-18 | PASS |
| B03 | prompt-bundesliga-2011-12-top-ten | codex/gpt-6.2-sol | claude-opus-5-5 | `https://www.bundesliga.com/en/bundesliga/table/2011-2012`, 34 played | Bremen and Nürnberg are tied on 42 at 9th/10th, both inside the set. 10th Nürnberg 42 vs 11th Hoffenheim 41. | None. 10/10. | None | 2026-12-18 | PASS |
| B03 | prompt-ligue-1-2020-21-top-ten | codex/gpt-6.2-sol | claude-opus-5-5 | LFP/DNCG "Situation du football professionnel, saison 2020/2021", PDF p.35 (`https://www.lfp.fr/assets/rapport_francais_dncg_rvb_final_83db3db107.pdf#page=35`) | 10th Metz 47 vs 11th Saint-Étienne 46. | None. 10/10. Merge blocker: Montpellier is owned twice across batches (see §1). | None | 2026-12-18 | PASS |
| B03 | prompt-eredivisie-2018-19-top-ten | claude-opus-5-5 (drafted during this audit; the drafter had left it on `hold`) | claude-opus-5-5 (self-check only, **not** an independent audit) | Organizer: eredivisie.nl standings API, Wayback capture 2019-07-04 (`https://web.archive.org/web/20190704105957id_/https://www.eredivisie.nl/DesktopModules/DotControl/DCEredivisieLive/API/Standing/GetStandings?moduleId=450&tabId=91&_=1562237983592`), round 38, 34 played. Cross-check: RSSSF `https://www.rsssf.org/tablesn/ned2019.html`. | 10th Willem II 44 vs 11th Heerenveen 41, no boundary tie. Groningen and ADO are tied on 45 at 8th/9th, both inside. | The drafter's PLACEHOLDER hold (no reachable organizer table) is now resolved: the archived organizer table and RSSSF agree on all 10 (Ajax, PSV, Feyenoord, AZ, Vitesse, Utrecht, Heracles, Groningen, ADO, Willem II). | Full draft added: 10 answers, hints `Netherlands` / `2018/19`, editorial tiers and seeds, and 6 `newEntities` (ADO Den Haag, FC Groningen, FC Utrecht, Heracles Almelo, Vitesse, Willem II). Vitesse, FC Utrecht and FC Groningen copy B07's canonical names and aliases exactly. No alias collisions. | 2026-12-18 | **HOLD**: self-drafted. Needs an independent audit by a non-Claude model before merge. |
| B03 | prompt-eredivisie-2018-19-top-ten | claude-opus-5-5 | codex/gpt-6.3-astra | [Eredivisie, 4 July 2019 capture](https://web.archive.org/web/20190704105957id_/https://www.eredivisie.nl/DesktopModules/DotControl/DCEredivisieLive/API/Standing/GetStandings?moduleId=450&tabId=91&_=1562237983592), [RSSSF](https://www.rsssf.org/tablesn/ned2019.html) | Final 2018/19 ranks 1–10 after 34 matches. Willem II 44 vs 11th sc Heerenveen 41. | None. Both tables agree on 10/10. Canonical names and hints match. No normalized alias collisions. | None. Independent audit clears the prior self-review hold. | 2026-12-18 | PASS |

### AFCON 2023 round of 16: post-round evidence

The organizer's page (CAF fixture article) was published after the group stage. It establishes the 16 entrants and the dates. RSSSF "African Nations Cup 2023" (`https://www.rsssf.org/tables/2023a.html`, "Playoff Stage") lists the result of all eight ties, 27–30 Jan 2024:

- Angola 3–0 Namibia
- Nigeria 2–0 Cameroon
- Equatorial Guinea 0–1 Guinea
- Egypt 1–1 DR Congo (7–8 pens)
- Cape Verde 1–0 Mauritania
- Senegal 1–1 Ivory Coast (4–5 pens)
- Mali 2–1 Burkina Faso
- Morocco 0–2 South Africa

Every listed team played, and there were no walkovers.

## Cross-batch and catalog notes (non-blocking for these PASS verdicts)

1. **Merge blocker: Montpellier has two owners.** B03 defines `club-montpellier` (canonical `Montpellier`, alias `Montpellier HSC`). B07 defines `club-montpellier-hsc` (canonical `Montpellier HSC`, alias `Montpellier`). Both normalized keys therefore have two owners in the `club` category. The merger must pick one entity and point both batches' answers at its canonical name. The auditor did not edit B07, which is out of scope.
2. **Men's-team nicknames on women's prompts.** The shared country entities carry aliases such as `USMNT`, `Three Lions`, `Socceroos`, `Samurai Blue`, `Les Bleus`, `Super Eagles`, `Bafana Bafana` and `Atlas Lions`. These are accepted on B02 L5, L6 and L8. Germany's `West Germany` alias is accepted on post-1990 prompts (B02 L2, L4, L6, L7, L8). These come from production entities. Each answer's aliases exactly match its entity's aliases, so they were not removed in the drafts, which would create answer/entity drift. Consider a catalog-level policy (e.g. per-prompt alias exclusions) later.
3. **Duplicate `newEntities` across batches with differing definitions.** Same id and canonical name, but different `aliases` or `subtitle`:
   - Birmingham City (B03 `[]` vs B07 `["Birmingham"]`)
   - Hannover 96 (B07 adds `Hannoverscher SV 96`)
   - Parma (B07 adds `Parma Calcio`)
   - Stade Rennais (B03 adds `Stade Rennais FC`; B06/B07 `["Rennes"]`)
   - FC Metz, OGC Nice, FC Utrecht, FC Groningen, Vitesse (subtitle only; B07 has none)
   - Players Schweinsteiger, Kroos, Chiellini, Bonucci, Lloris, Carragher, Pepe (vs B08) and Romero, Varane (vs B09): subtitle only

   Málaga (B03 = B06) is identical. The merger should union aliases (after re-running the collision check) and keep one subtitle.
4. **Cosmetic.** Liverpool 2005 and Barcelona 2011 starters added in B01 carry subtitle `"Player"` with no nationality. Single-name entities `Pepe`, plus the aliases `Pedro`, `Emerson`, `Cédric` and `Xavi`, have no collision today. Re-check them if players such as Nicolas Pépé, Pedro (Flamengo) or Emerson Royal are added later.
5. **Hints.** All `hintCountry` and `hintEra` values were checked. B01 national-team prompts use the team's country, which matches the FIFA/UEFA team for every starter. Club-final prompts and B02/B03 use the edition or season label, which matches the cutoff.

## Summary

| Batch | In scope | PASS | PASS-WITH-CORRECTIONS | HOLD |
| --- | ---: | ---: | ---: | ---: |
| B01 | 10 | 10 | 0 | 0 |
| B02 | 10 | 9 | 1 (L9, evidence added; answers unchanged) | 0 |
| B03 | 9 draft + 1 former hold | 9 | 0 | 1 (L10, self-drafted, needs independent audit) |

The auditor found no factual errors in the 29 drafts: no omissions, no extras and no misspelled canonical names. Every cutoff date matches the organizer record. Draft files now carry `auditStatus`, `auditedBy` and `auditedAt` on every audited prompt. `status`, `verifiedAt` and `sourceNote` were left for the merge step.

## Correction re-audit

Reviewed on 2026-12-18 by `codex/gpt-6.3-astra`. Each row covers the correction by `claude-opus-5-5` to the original audit above.

| Batch | Prompt | Evidence | Finding | Verdict |
| --- | --- | --- | --- | --- |
| B02 | prompt-afcon-2023-round-of-16 | [www.rsssf.org](https://www.rsssf.org/tables/2023a.html) | All eight Playoff Stage results on 27–30 January 2024 confirm the 16 entrants played. | PASS |

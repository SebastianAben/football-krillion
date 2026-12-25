# PB03a Stage 1 batch plan

**DRAFT / UNVERIFIED** applies to every topic below. Each numbered line proposes one English prompt. Sizes are workload estimates of distinct answers per prompt, pending source collection. No list has passed fact audit. Follow the [curation guide](trivia-curation-guide.md) before promotion.

The v1.0.0 bank has 35 prompts in each core mode, 434 answer rows and 449 entities. Eight prompts also carry the Christmas tag. Count those once per eligible core mode and exclude Christmas-only content. All 90 candidates target Daily, Casual and Ranked. With all approved, each mode would reach 125. Stop only after each has at least 120 and every category has at least eight. Replace rejected topics if either minimum is missed.

| Batch | Category | Current | Proposed | Potential | Draft effort |
| --- | --- | ---: | ---: | ---: | --- |
| B01 | player | 8 | 10 | 18 | light |
| B02 | country | 7 | 10 | 17 | light |
| B03 | club | 5 | 10 | 15 | light |
| B04 | manager | 4 | 10 | 14 | heavy |
| B05 | stadium | 3 | 10 | 13 | light |
| B06 | tournament | 2 | 10 | 12 | light |
| B07 | trophy | 2 | 10 | 12 | heavy |
| B08 | record | 2 | 10 | 12 | heavy |
| B09 | transfer | 2 | 10 | 12 | heavy |

Light batches suit a lower-cost drafter using one official list per question. Heavy batches require reconciliation across records. Every batch needs independent audit by another model. Escalate a light topic if the official list proves incomplete. Start B09 and B08 alongside light drafting to allow for disputed records. Use the batch and line number as the audit key.

## B01 · Player · light

Ask for a starter for the named side in the final. Expect 11 per topic. Use the organizer's official final match sheet, excluding substitutes. For UEFA use the [EURO archive](https://www.uefa.com/uefaeuro/history/) or [Champions League archive](https://www.uefa.com/uefachampionsleague/history/).

1. Argentina, 2022 men's World Cup — FIFA
2. France, 2018 men's World Cup — FIFA
3. Germany, 2014 men's World Cup — FIFA
4. Spain, 2010 men's World Cup — FIFA
5. Japan, 2011 Women's World Cup — FIFA
6. USA, 2019 Women's World Cup — FIFA
7. Italy, EURO 2020 — UEFA
8. Portugal, EURO 2016 — UEFA
9. Liverpool, 2005 men's Champions League — UEFA
10. Barcelona, 2011 men's Champions League — UEFA

## B02 · Country · light

Ask for a national team in the specified knockout round. Use the organizer's final bracket. Expect 16 teams for a round of 16 and eight for quarter-finals.

1. 2018 men's World Cup round of 16 — FIFA
2. 2014 men's World Cup quarter-finals — FIFA
3. 2002 men's World Cup round of 16 — FIFA
4. 1998 men's World Cup quarter-finals — FIFA
5. 2023 Women's World Cup round of 16 — FIFA
6. 2019 Women's World Cup quarter-finals — FIFA
7. Men's EURO 2024 round of 16 — UEFA
8. Women's EURO 2022 quarter-finals — UEFA
9. Men's AFCON 2023 round of 16 — CAF
10. Men's Asian Cup 2023 quarter-finals — AFC

## B03 · Club · light

Ask for a club in the final top ten of the named men's league season. Expect ten per topic. Use the named league's official final table after sanctions.

1. English Premier League 1995/96 — Premier League
2. English Premier League 2003/04 — Premier League
3. English Premier League 2015/16 — Premier League
4. Spanish first division 2004/05 — LALIGA
5. Spanish first division 2013/14 — LALIGA
6. Italian Serie A 2009/10 — Lega Serie A
7. Italian Serie A 2022/23 — Lega Serie A
8. German Bundesliga 2011/12 — Bundesliga
9. French Ligue 1 2020/21 — LFP
10. Dutch Eredivisie 2018/19 — Eredivisie

## B04 · Manager · heavy

Ask for the head coach on the match sheet at a team's first match in the specified round. Count distinct coaches. Expect 8–16 per topic. Compare each organizer's match sheets with federation or club match reports. Resolve caretaker roles and suspensions.

1. 2022 men's World Cup round of 16 — FIFA and national federations
2. 2010 men's World Cup quarter-finals — FIFA and national federations
3. 2002 men's World Cup quarter-finals — FIFA and national federations
4. 2023 Women's World Cup round of 16 — FIFA and national federations
5. Men's EURO 2016 quarter-finals — UEFA and national federations
6. Men's EURO 2024 quarter-finals — UEFA and national federations
7. Men's Champions League 2003/04 quarter-finals — UEFA and clubs
8. Men's Champions League 2011/12 quarter-finals — UEFA and clubs
9. Men's Champions League 2019/20 quarter-finals — UEFA and clubs
10. Men's Europa League 2023/24 quarter-finals — UEFA and clubs

## B05 · Stadium · light

Ask for a venue used in the finals tournament. Use the organizer's edition venue list. Expect 8–20 per topic. Use tournament-era names and reconcile commercial aliases. Check actual match use if a venue was replaced.

1. 1994 men's World Cup — FIFA
2. 1998 men's World Cup — FIFA
3. 2002 men's World Cup — FIFA
4. 2006 men's World Cup — FIFA
5. 2010 men's World Cup — FIFA
6. 2014 men's World Cup — FIFA
7. 2018 men's World Cup — FIFA
8. 2023 Women's World Cup — FIFA
9. Men's EURO 2016 — UEFA
10. Men's EURO 2020 — UEFA

## B06 · Tournament · light

Ask for a club in the named competition round. Use the organizer's knockout draw as played. Expect 16 for a round of 16 and eight for quarter-finals.

1. Men's Champions League 2004/05 round of 16 — UEFA
2. Men's Champions League 2012/13 quarter-finals — UEFA
3. Men's Champions League 2023/24 round of 16 — UEFA
4. Men's Europa League 2010/11 quarter-finals — UEFA
5. Men's Europa League 2018/19 round of 16 — UEFA
6. Men's Europa Conference League 2021/22 quarter-finals — UEFA
7. Women's Champions League 2022/23 quarter-finals — UEFA
8. Copa Libertadores 2019 round of 16 — CONMEBOL
9. Copa Sudamericana 2023 quarter-finals — CONMEBOL
10. Men's Club World Cup 2025 round of 16 — FIFA

## B07 · Trophy · heavy

Ask for distinct winning clubs in men's domestic cup finals by inclusive final year. Expect 6–20 per topic. Compare the named organizer's honours roll with [RSSSF](https://www.rsssf.org/) national cup histories or federation final reports. Check renamed competitions, shared honours and cancellations.

1. English League Cup 1980–2024 — EFL
2. Copa del Rey 1980–2024 — RFEF
3. Coppa Italia 1980–2024 — Lega Serie A
4. DFB-Pokal 1980–2024 — DFB
5. Coupe de France 1980–2024 — FFF
6. KNVB Cup 1980–2024 — KNVB
7. Scottish Cup 1980–2024 — Scottish FA
8. Taça de Portugal 1980–2024 — FPF
9. Copa do Brasil 1989–2024 — CBF
10. Emperor's Cup 1980–2024 — JFA

## B08 · Record · heavy

Ask for players in the top ten by the named metric, including all ties at tenth. Expect 10–18 each. Use official historical leaderboards and independently compare season or edition logs. Exclude qualifiers and shoot-out kicks. Reframe if ties make the set unwieldy or metric definitions diverge.

1. Premier League goals through 2023/24 — Premier League stats and season scoring tables
2. Premier League appearances through 2023/24 — Premier League stats and appearance logs
3. Premier League clean sheets by goalkeeper through 2023/24 — Premier League stats and match logs
4. Men's Champions League goals from 1992/93 through 2023/24 — UEFA records and season logs
5. Men's Champions League appearances from 1992/93 through 2023/24 — UEFA records and lineups
6. Men's EURO finals goals through 2024 — UEFA records and edition reports
7. Men's EURO finals appearances through 2024 — UEFA records and lineups
8. Men's World Cup finals goals through 2022 — FIFA records and RSSSF match logs
9. Men's World Cup finals appearances through 2022 — FIFA records and RSSSF lineups
10. Women's World Cup finals goals through 2023 — FIFA records and edition reports

## B09 · Transfer · heavy

Ask for players signed by the specified men's first team, permanently or on loan, across the named summer windows, inclusive. Expect 8–25 distinct arrivals per topic. Start with Premier League summer transfer roundups for each year and reconcile with dated announcements from the named club and selling clubs. Include confirmed free transfers, incoming loans (owner decision, 24 December 2026) and permanent conversions in the effective window. Exclude academy promotions, loan returns, development-squad loans and future registrations. Narrow or replace a topic if the first-team boundary cannot be verified.

1. Arsenal, 2021–2023 — Premier League and Arsenal
2. Liverpool, 2016–2017 (2015 dropped: disputed registration) — Premier League and Liverpool
3. Manchester City, 2016–2018 — Premier League and Manchester City
4. Manchester United, 2019–2021 — Premier League and Manchester United
5. Chelsea, 2014–2016 — Premier League and Chelsea
6. Tottenham Hotspur, 2020–2022 — Premier League and Tottenham Hotspur
7. Everton, 2017–2019 — Premier League and Everton
8. West Ham United, 2018–2019 (2020 dropped: disputed registration) — Premier League and West Ham United
9. Brighton & Hove Albion, 2021–2023 — Premier League and Brighton & Hove Albion
10. Newcastle United, 2022–2024 — Premier League and Newcastle United

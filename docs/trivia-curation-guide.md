# Curating Football Krillion trivia

Use the [Stage 1 batch plan](pb03a-batch-plan.md) to pick a topic. Every candidate starts as **DRAFT / UNVERIFIED** outside both production JSON files. Keep incomplete evidence and unresolved claims marked **PLACEHOLDER**. Synthetic test examples belong in tests as `SYNTHETIC_FIXTURE`.

## What makes a playable question

Ask for one answer in plain English. A player has 25 seconds. Specify the competition, team level, edition or inclusive seasons and the qualifying event. Choose a set that an auditor can enumerate completely. Aim for 8–24 distinct entities, with at least five and a credible choice at every tier. Narrow the scope if a list is too broad. Never truncate valid answers to hit a target.

Prefer completed editions and historical tables. Avoid live standings, current rosters, transfer rumours, undisclosed fee rankings and subjective superlatives. Distinguish a registered squad from starters, and a final tournament from qualifying. Define ties, loans, name changes, predecessor teams, replayed finals and vacated results wherever they affect membership.

## Transfer questions

For arrivals in the men's first team, permanent or on loan, use the squad assignment at signing.

- Exclude players signed for the academy or under-23 squad, including its under-21 equivalent. A later senior debut does not change the original assignment.
- Count a senior permanent signing even when the club immediately loans the player out, including back to the selling club. Count the signing once, in the window when it took effect. The loan return adds no second entry.

Check the club announcement and league record for the effective window. Age alone cannot establish squad assignment. If sources disagree about the registration window, document the conflict and keep the question on hold until resolved.

**Owner decision, 20 December 2026: ambiguous squad assignment counts.** A player whose status is ambiguous between a development (U21/U23) squad and the senior squad is counted.

- Count a player signed in the window unless the signing club clearly places him in the academy, U21 or U23 squad. Its signing announcement is the primary record. Its own squad or profile pages from that season also count. Only such a club record excludes him.
- A single non-club record placing him in a development squad does not exclude him. That covers a Wikipedia 'Team' column, a press report, a fan site or a selling club's statement.
- Count back-up goalkeepers who did duty for both the U23 side and the senior squad.
- The rule only settles squad assignment. Each question's own scope still applies. Every counted signing, permanent or on loan, must still take effect inside the stated window.
- Record the club wording, or its absence, in the evidence and the audit log.

**Owner decision, 24 December 2026: loans count, club pages are evidence, HOLD is for window disputes.** This replaces the earlier rule that excluded incoming loans.

- Count a player who joins the first team on loan inside the window. Word the question "permanent or loan signing" so the player knows.
- Count him once. If the loan later becomes permanent, `hintEra` names the first counted arrival. A conversion inside the window still counts when the loan began in an earlier window.
- Exclude loan returns, extensions of a loan that began outside the window, and loans the signing club announced for its academy, U21 or U23 squad.
- A squad or profile page on the club's official site is valid evidence.
- Use HOLD only when the transfer date or the window is disputed. Settle an unclear squad assignment with the 20 December rule instead.

## Evidence and dates

1. Start with the organizer's final records. Use FIFA, UEFA, the relevant confederation, federation or league. Prefer match sheets, official tables and dated competition reports over summaries. For transfers check the registering league and both clubs' announcements where available.
2. Use a specialist archive such as [RSSSF](https://www.rsssf.org/) or a national association archive to reconstruct gaps and cross-check historical sets. Record discrepancies and keep the item in draft until resolved. Search snippets, unsourced lists and model recollection cannot establish membership.
3. Save the direct URLs, titles, access dates and table rows or PDF pages needed to reproduce the set. A competition homepage alone is insufficient. Show how the evidence covers exclusions and ties as well as inclusions.

Put the inclusive cutoff in `questionText` and expand it in `cutoffNote`. Players see `cutoffNote` as the "Rules" line while they answer, so it must state rules only and never name an answer. Put decisions about named players or clubs at the end of `sourceNote` ("Curation decisions: …"), which stays on the server. Use official edition labels even if the event was played later. For windows specify the registration dates and jurisdiction. Freeze the set at that boundary. A later season requires a new review. Correct historical errors through the same audit process.

Set `verifiedAt` to the actual final fact-check date in calendar format `YYYY-MM-DD`. Use this existing production convention for `sourceNote` after audit only.

> Verified YYYY-MM-DD against [publisher, title, edition, pinpoint] ([direct URL]). The rarityTier and seedPickCount values are editorial placeholders.

The dated prefix must match `verifiedAt`. The final sentence refers only to balancing. A draft uses `status: draft` in working notes, has no verification date and never carries the verified prefix. Production has no workflow status field. Integrity checks verify the format, while the independent audit verifies the facts.

## Data contract and alias checks

- Both JSON roots have `version` and `verifiedAt`, with arrays named `prompts` and `entities`. Give each prompt and entity an explicit, stable, unique `id`. Use `category` for the topic and `answerEntityType` for the autocomplete category. A transfer question can accept clubs. Stage 1 uses `modePools` containing `daily`, `casual` and `ranked`. The optional `christmas` tag adds festive eligibility.
- An entity contains `canonicalName`, `category`, `aliases` and an optional English `subtitle`. Reuse it by exact canonical spelling and answer type. Keep original diacritics. Include established abbreviations and international variants. Avoid ambiguous surnames, initials and nicknames.
- Compare every canonical name and alias with `normalizeFootballText` in `src/engine/match/normalize.ts`. It folds case and diacritics, handles selected transliterations and normalizes punctuation. Skip redundant spellings. Within an autocomplete category each normalized key must have one owner across catalog and answer aliases. Different roles can share a spelling. Test both the typed query and lock-in.
- Each entry in `answers` needs `canonicalName`, `aliases`, `rarityTier`, positive integer `seedPickCount` and a verified `hintCountry` or `hintEra`. Keep accepted aliases consistent with autocomplete. The loader derives answer IDs from prompt ID and one-based position. Preserve existing order to avoid reassigning historical IDs.

## Editorial balancing

Rank familiarity **within the question**. Start with accessible choices, add several less obvious middle options and reserve the highest scores for defensible deep cuts. Reframe a question if five tiers feel arbitrary. The following are observations from the 35-prompt v1.0.0 bank, not quotas or measured player behaviour.

| Tier | Base points | Answers | Observed seed range |
| --- | ---: | ---: | ---: |
| tap_in | 10 | 84 | 381–606 |
| inside_box | 25 | 100 | 139–268 |
| outside_box | 50 | 105 | 61–117 |
| screamer | 75 | 90 | 15–42 |
| half_field | 100 | 55 | 1–9 |

The loader derives base points from the fixed tier and maps the seed to initial pick count. Give more familiar picks higher initial weights. Never infer a historical statistic or change a tier from pick percentages. Skin bonuses apply only in Casual.

## Batch workflow

1. **Draft** the question, scope, category, answer type and exclusions outside production. Compare against existing questions and other batches for equivalent answer sets.
2. **Collect evidence** and reconstruct the full set. Record a source per claim including hints, normalize aliases, then propose tiers and seeds separately.
3. **Audit independently** with a different model from the drafter. Have it reconstruct the set from primary records before comparing. Check omissions, extras, aliases, dates, hints and ambiguous interpretations. Log one row per prompt with batch ID, prompt ID, drafter and auditor models, evidence links, cutoff, discrepancies, corrections, audit date and PASS or HOLD. Re-audit every correction. HOLD stays outside production.
4. **Merge only PASS items** into the two JSON files after all included items pass. Update root versions and dates together. Run the integrity suite and confirm the loader and `src/db/seed.ts` preserve counts, IDs and fields. Verify database seeding on an isolated configured database when available. Keep answer lists and tiers server-side.
5. **Close Stage 1** by enabling `ENFORCE_PB03A_STAGE_ONE` in `tests/server/curatedDatasetIntegrity.test.ts`. Run `pnpm typecheck && pnpm lint && pnpm test && pnpm build`. Exercise three consecutive Casual matches for one client, excluding today's Daily and the prior two Casual matches. Record actual results and any unrun checks.

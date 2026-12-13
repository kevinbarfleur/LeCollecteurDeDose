---
id: sprint-001
title: Redesign the Marché and the ladder, and bring back the season-1 collections
goal: Kevin takes an offer unaided, switches the ladder to season 1, opens a
  profile, and finds his season-1 cards in the Coffre
status: active
created: 2026-12-13T17:11:01.998Z
updated: 2026-12-13T21:00:00.000Z
---

## Intention

A player understands the Marché at a glance and trades without guessing; anyone can open the ladder of any season, see a player's profile (ascendancy, No Balls, collection), and find their own season-1 collection in a Coffre tab.

## Constraints

- Design first: Marché, ladder with profiles and season switcher, and the season-1 Coffre tab are drawn in Hideout and validated by Kevin before integration.
- Season 1 is linked to today's players by Twitch id only (never by username): each season-1 username is resolved to its current Twitch account at import; the three that no longer resolve (orange_mecanique, sinangmc, nuclearbomb_code_is_1234) go through a hand-kept mapping. Season 1 is a frozen archive, read only.
- The current season stays the default of the ladder and the Coffre; no odds nor hidden numbers shown to players.

## Acceptance

Kevin opens the Marché and takes an offer without help; opens the ladder, switches to season 1 and back, opens a player's profile; opens his Coffre, switches to the season-1 tab and finds the cards of orange_mecanique.

## Facts (December 13, 2026)

Season 1 (Supabase): 46 users, 31 with cards, 15,157 copies; only one has a Twitch id stored. 28 usernames resolve to a Twitch account today, 9 of them already play season 2. Every season-1 card uid exists in Neon (sets poe1 and community).

## Done (December 13, 2026)

- Designs validated by Kevin: design/marche-v2.design (the Marché) and design/classement-saisons.design (the Panthéon, second direction; the first is in the document's history).
- Database: db/neon/037_season_archives.sql (seasons, archive of season 1 apart from the inventory, ladder_marks(), exile_feats()); tools/archive/import-season1.mjs (Supabase read only, Twitch ids, tools/archive/season1-identities.json): 31 players, 15,157 copies, 29 linked to an account.
- Site: the Panthéon (pages/ladder/index.vue) with the seasons as chapters and a glance on hover; the steles (pages/ladder/[login].vue); the season-1 tab of the Coffre (pages/collection.vue); the Marché (pages/trades.vue).
- Tests: tools/db/archives.test.mjs, tests/e2e/ladder.spec.ts (seasons, glance, stele, Coffre), tests/e2e/trades.spec.ts (new gestures).

- « Parcourir tout son Coffre »: the read-only Coffre of an exile (pages/ladder/[login]/coffre.vue), wanted by Kevin.
- The case of a stele stays chosen automatically (Kevin, December 13).
- Production: migration 037 applied and season 1 imported (31 players, 15,157 copies) before the merge of PR #58.

## Go live

The site deploys itself when main changes: migration 037 and the import of season 1 go to production before the merge.


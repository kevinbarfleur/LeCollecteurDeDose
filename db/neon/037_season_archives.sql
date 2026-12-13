-- The seasons, and the archive of the closed ones (sprint-001).
-- Season 1 was played on the old site (Supabase), from December 2025 to March 2026. Its collections are
-- imported once into these tables by tools/archive/import-season1.mjs, and never change again: they live
-- apart from the inventory, so no function of the game (the Altar, the Marché, the chat's events, the
-- Registre of the current season) can ever reach them. A season-1 player is known by the name they had
-- then; their Twitch id is the account found for that name when importing (or set by hand for a name
-- that no longer exists), never a guess on today's names: the Coffre shows a player the archive whose
-- twitch_id is theirs.

CREATE TABLE IF NOT EXISTS collector.seasons (
  number smallint PRIMARY KEY CHECK (number > 0),
  name text NOT NULL,
  -- The set the season was played with (its shared sets count too)
  set_id text NOT NULL,
  started_on date,
  ended_on date,
  archived boolean NOT NULL DEFAULT false
);

INSERT INTO collector.seasons(number,name,set_id,started_on,ended_on,archived) VALUES
  (1,'Path of Exile','poe1','2025-12-10','2026-03-29',true),
  (2,'Path of Exile 2','poe2',NULL,NULL,false)
ON CONFLICT (number) DO NOTHING;

CREATE TABLE IF NOT EXISTS collector.archive_players (
  season smallint NOT NULL REFERENCES collector.seasons(number),
  -- The name of the player during that season
  login text NOT NULL,
  -- Their Twitch account today, when one was found for that name; NULL otherwise
  twitch_id text,
  vaals integer NOT NULL DEFAULT 0 CHECK (vaals >= 0),
  boosters integer NOT NULL DEFAULT 0 CHECK (boosters >= 0),
  PRIMARY KEY (season, login)
);
-- One account holds at most one name per season
CREATE UNIQUE INDEX IF NOT EXISTS archive_players_account ON collector.archive_players(season, twitch_id) WHERE twitch_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS collector.archive_cards (
  season smallint NOT NULL,
  login text NOT NULL,
  uid integer NOT NULL REFERENCES collector.cards(uid),
  normal integer NOT NULL DEFAULT 0 CHECK (normal >= 0),
  foil integer NOT NULL DEFAULT 0 CHECK (foil >= 0),
  synthesised integer NOT NULL DEFAULT 0 CHECK (synthesised >= 0),
  PRIMARY KEY (season, login, uid),
  FOREIGN KEY (season, login) REFERENCES collector.archive_players(season, login) ON DELETE CASCADE,
  CHECK (normal + foil + synthesised > 0)
);

-- What the ladder shows of every exile of the current season (pages/ladder.vue): the ascendancy they
-- wear and their level of No Balls (0 while the gauge is off). Read only.
CREATE OR REPLACE FUNCTION collector.ladder_marks()
RETURNS TABLE(player_id text, ascendancy text, no_balls integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT p.twitch_id, a.ascendancy,
    CASE WHEN collector.setting('no_balls.enabled') >= 1
      THEN COALESCE(collector.no_balls_level(collector.no_balls_points(p.twitch_id, statement_timestamp())), 0)
      ELSE 0 END
  FROM collector.players p
  LEFT JOIN collector.player_ascendancies a ON a.player_id=p.twitch_id
    AND a.set_id=(SELECT active_set FROM collector.season WHERE singleton)
$$;

-- The feats of an exile in the current season, for their stele (pages/ladder/[login].vue). Read only.
CREATE OR REPLACE FUNCTION collector.exile_feats(p_player text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  WITH current_set AS (SELECT active_set AS id FROM collector.season WHERE singleton)
  SELECT jsonb_build_object(
    -- At the Altar: the Temple's verdicts are the Temple's
    'vaals', (SELECT count(*) FROM collector.corruptions c, current_set s
      WHERE c.player_id=p_player AND c.set_id=s.id AND COALESCE(c.source,'altar') NOT LIKE 'temple%'),
    'synthesised', (SELECT COALESCE(sum(quantity),0) FROM collector.synthesised_inventory WHERE player_id=p_player),
    'corrupted', (SELECT COALESCE(sum(quantity),0) FROM collector.corrupted_inventory WHERE player_id=p_player),
    'trades', (SELECT count(*) FROM collector.trade_offers o, current_set s
      WHERE o.set_id=s.id AND o.status='accepted' AND (o.player_id=p_player OR o.partner_id=p_player)),
    'temples', (SELECT count(DISTINCT t.id) FROM collector.temples t, current_set s
      WHERE t.set_id=s.id AND (t.host_id=p_player OR EXISTS (SELECT 1 FROM collector.temple_entries e WHERE e.temple_id=t.id AND e.player_id=p_player))),
    'boosters', (SELECT COALESCE(sum(o.packs),0) FROM collector.openings o, current_set s WHERE o.player_id=p_player AND o.set_id=s.id))
$$;

REVOKE ALL ON FUNCTION collector.ladder_marks() FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.exile_feats(text) FROM PUBLIC;

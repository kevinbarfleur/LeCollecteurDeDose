-- The gifts of the events, December 25, 2026: one exclusive card per player and per event, taken as it
-- is ('keep') or Vaaled ('vaal'), which always gives its other version. Additive.
-- An event card never enters collector.cards: no booster, Altar, trade, Temple, ladder nor Registry can
-- see it. The claim is the ownership; what the card looks like is in catalog-data/event-cards.json.
--
-- To launch a gift:       UPDATE collector.event_gifts SET opened_at=now() WHERE id='merry-vaalmas-2026';
-- To show it to a few:    UPDATE collector.event_gifts SET testers=ARRAY['<twitch id>'] WHERE id='...';
-- To stop it at once:     UPDATE collector.event_gifts SET opened_at=NULL WHERE id='...';

CREATE TABLE IF NOT EXISTS collector.event_gifts (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  -- Null: not launched, nobody sees it but its testers
  opened_at timestamptz,
  closes_at timestamptz NOT NULL,
  testers text[] NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS collector.event_gift_claims (
  gift_id text NOT NULL REFERENCES collector.event_gifts,
  -- No reference to collector.players: an account that signs in for the first time has no row there yet
  player_id text NOT NULL CHECK (player_id ~ '^[0-9]{1,20}$'),
  choice text NOT NULL CHECK (choice IN ('keep','vaal')),
  claimed_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (gift_id, player_id)
);
CREATE INDEX IF NOT EXISTS event_gift_claims_player ON collector.event_gift_claims(player_id);

-- January 1 included, in Paris
INSERT INTO collector.event_gifts(id, closes_at)
VALUES ('merry-vaalmas-2026', timestamp '2027-01-02 00:00' AT TIME ZONE 'Europe/Paris') ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION collector.event_gift_open(p_gift text, p_player text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM collector.event_gifts g WHERE g.id=p_gift AND statement_timestamp() < g.closes_at
    AND (g.opened_at <= statement_timestamp() OR p_player = ANY(g.testers)))
$$;

-- The gift waiting for a player, the one that closes first; null when there is none.
CREATE OR REPLACE FUNCTION collector.event_gift_waiting(p_player text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT g.id FROM collector.event_gifts g WHERE collector.event_gift_open(g.id, p_player)
    AND NOT EXISTS (SELECT 1 FROM collector.event_gift_claims c WHERE c.gift_id=g.id AND c.player_id=p_player)
  ORDER BY g.closes_at, g.id LIMIT 1
$$;

-- Where an event stands, for its page: 'soon', 'open' or 'over'; null when there is no such event.
CREATE OR REPLACE FUNCTION collector.event_gift_state(p_gift text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT CASE WHEN statement_timestamp() >= closes_at THEN 'over' WHEN opened_at <= statement_timestamp() THEN 'open' ELSE 'soon' END
  FROM collector.event_gifts WHERE id=p_gift
$$;

-- One choice per player, for good: a second one (another tab, a retry) answers the first.
CREATE OR REPLACE FUNCTION collector.claim_event_gift(p_gift text, p_player text, p_choice text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE v_choice text;
BEGIN
  SELECT choice INTO v_choice FROM collector.event_gift_claims WHERE gift_id=p_gift AND player_id=p_player;
  IF FOUND THEN RETURN v_choice; END IF;
  IF NOT collector.event_gift_open(p_gift, p_player) THEN RAISE EXCEPTION 'The gift is closed' USING ERRCODE='22023'; END IF;
  INSERT INTO collector.event_gift_claims(gift_id,player_id,choice) VALUES (p_gift,p_player,p_choice) ON CONFLICT DO NOTHING;
  SELECT choice INTO v_choice FROM collector.event_gift_claims WHERE gift_id=p_gift AND player_id=p_player;
  RETURN v_choice;
END $$;
REVOKE ALL ON FUNCTION collector.event_gift_open(text,text),collector.event_gift_waiting(text),collector.event_gift_state(text),collector.claim_event_gift(text,text,text) FROM PUBLIC;

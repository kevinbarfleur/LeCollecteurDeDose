-- The Temple: the streamer opens a session, players set one card each on the Altar for free,
-- the streamer closes the doors and corrupts their own card. The outcome is read as a movement
-- and every card placed undergoes it from its own finish. No protection of any kind applies.
-- Spec: docs/TEMPLE.md.

-- Where a corruption comes from. Only Altar and host corruptions spend an orb: Temple
-- placements are free, so they never count for No Balls or ascendancy feats.
ALTER TABLE collector.corruptions ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'altar';
DO $$ BEGIN
  ALTER TABLE collector.corruptions ADD CONSTRAINT corruptions_source CHECK (source IN ('altar','temple_host','temple'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS collector.temples (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9]{10}$'),
  request_id uuid NOT NULL UNIQUE,
  author text NOT NULL CHECK (author ~ '^[0-9]+$'),
  set_id text NOT NULL REFERENCES collector.sets(id),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed','resolved','cancelled')),
  host_id text REFERENCES collector.players(twitch_id),
  host_request uuid,
  host_uid integer REFERENCES collector.cards(uid),
  host_foil boolean,
  host_outcome text,
  host_result_uid integer REFERENCES collector.cards(uid),
  -- Bumped at every change: the live page polls it and only reloads what changed.
  version integer NOT NULL DEFAULT 1,
  opened_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  closed_at timestamptz,
  resolved_at timestamptz
);
-- One session at a time can be open or waiting for its sacrifice.
CREATE UNIQUE INDEX IF NOT EXISTS temples_one_live ON collector.temples((true)) WHERE status IN ('open','closed');
CREATE INDEX IF NOT EXISTS temples_opened ON collector.temples(opened_at DESC);

CREATE TABLE IF NOT EXISTS collector.temple_entries (
  temple_id text NOT NULL REFERENCES collector.temples(id),
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  uid integer NOT NULL REFERENCES collector.cards(uid),
  foil boolean NOT NULL,
  escrow_id uuid,
  status text NOT NULL DEFAULT 'placed' CHECK (status IN ('placed','resolved','returned')),
  outcome text,
  result_uid integer REFERENCES collector.cards(uid),
  placed_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (temple_id, player_id)
);
ALTER TABLE collector.corruptions ADD COLUMN IF NOT EXISTS temple_id text REFERENCES collector.temples(id);

-- What a card placed in the Temple undergoes when the host's card gets p_host_outcome.
CREATE OR REPLACE FUNCTION collector.temple_outcome(p_host_outcome text, p_foil boolean)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN p_host_outcome IN ('foil','synthesised') THEN CASE WHEN p_foil THEN 'synthesised' ELSE 'foil' END
    WHEN p_host_outcome='lose_foil' THEN CASE WHEN p_foil THEN 'lose_foil' ELSE 'nothing' END
    ELSE p_host_outcome END
$$;

CREATE OR REPLACE FUNCTION collector.temple_open(p_actor text, p_request uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  existing text;
  created text;
  settings collector.admin_settings%ROWTYPE;
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' OR p_request IS NULL THEN
    RAISE EXCEPTION 'Invalid Temple request' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('collector:temple'));
  SELECT id INTO existing FROM collector.temples WHERE request_id=p_request;
  IF FOUND THEN RETURN existing; END IF;
  SELECT * INTO settings FROM collector.admin_settings WHERE singleton;
  IF NOT settings.altar_open OR settings.maintenance THEN
    RAISE EXCEPTION 'The Altar is closed' USING ERRCODE='P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM collector.temples WHERE status IN ('open','closed')) THEN
    RAISE EXCEPTION 'A Temple session is already live' USING ERRCODE='P0003';
  END IF;
  INSERT INTO collector.temples(id,request_id,author,set_id)
    SELECT substr(md5(random()::text || clock_timestamp()::text || p_request::text),1,10), p_request, p_actor, active_set
    FROM collector.season WHERE singleton
    RETURNING id INTO created;
  PERFORM pg_notify('collector_temple', json_build_object('id',created,'event','open')::text);
  RETURN created;
END;
$$;

-- Places, replaces or (with p_uid NULL) withdraws the card of a player while the doors are open.
CREATE OR REPLACE FUNCTION collector.temple_place(p_player text, p_temple text, p_uid integer, p_foil boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  session collector.temples%ROWTYPE;
  previous collector.temple_entries%ROWTYPE;
BEGIN
  IF p_player IS NULL OR p_temple IS NULL OR (p_uid IS NULL) <> (p_foil IS NULL) THEN
    RAISE EXCEPTION 'Invalid Temple placement' USING ERRCODE='22023';
  END IF;
  -- The session row first (the doors close under the same lock), then the player.
  SELECT * INTO session FROM collector.temples WHERE id=p_temple FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown Temple session' USING ERRCODE='P0002'; END IF;
  IF session.status <> 'open' THEN RAISE EXCEPTION 'The doors of the Temple are closed' USING ERRCODE='P0001'; END IF;
  PERFORM 1 FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Card unavailable for the Temple' USING ERRCODE='P0002'; END IF;

  SELECT * INTO previous FROM collector.temple_entries WHERE temple_id=p_temple AND player_id=p_player;
  IF FOUND THEN
    IF (previous.uid,previous.foil) IS NOT DISTINCT FROM (p_uid,p_foil) THEN RETURN; END IF;
    PERFORM collector.escrow_release(previous.escrow_id);
    DELETE FROM collector.temple_entries WHERE temple_id=p_temple AND player_id=p_player;
  END IF;
  IF p_uid IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id
        WHERE c.uid=p_uid AND (c.set_id=session.set_id OR s.shared)) THEN
      RAISE EXCEPTION 'Card unavailable for the Temple' USING ERRCODE='P0002';
    END IF;
    INSERT INTO collector.temple_entries(temple_id,player_id,uid,foil,escrow_id)
      VALUES (p_temple,p_player,p_uid,p_foil,collector.escrow_take(p_player,p_uid,p_foil,'temple',p_temple));
  END IF;
  UPDATE collector.temples SET version=version+1 WHERE id=p_temple;
END;
$$;

CREATE OR REPLACE FUNCTION collector.temple_close(p_actor text, p_temple text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' THEN RAISE EXCEPTION 'Invalid Temple request' USING ERRCODE='22023'; END IF;
  UPDATE collector.temples SET status='closed', closed_at=statement_timestamp(), version=version+1
    WHERE id=p_temple AND status='open';
  IF NOT FOUND AND NOT EXISTS (SELECT 1 FROM collector.temples WHERE id=p_temple AND status='closed') THEN
    RAISE EXCEPTION 'The Temple cannot be closed' USING ERRCODE='P0001';
  END IF;
END;
$$;

-- Before the sacrifice only: every card goes back to its owner, nothing is spent.
CREATE OR REPLACE FUNCTION collector.temple_cancel(p_actor text, p_temple text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  session collector.temples%ROWTYPE;
  entry collector.temple_entries%ROWTYPE;
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' THEN RAISE EXCEPTION 'Invalid Temple request' USING ERRCODE='22023'; END IF;
  SELECT * INTO session FROM collector.temples WHERE id=p_temple FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown Temple session' USING ERRCODE='P0002'; END IF;
  IF session.status='cancelled' THEN RETURN; END IF;
  IF session.status NOT IN ('open','closed') THEN RAISE EXCEPTION 'The Temple cannot be cancelled' USING ERRCODE='P0001'; END IF;
  PERFORM 1 FROM collector.players WHERE twitch_id IN (SELECT player_id FROM collector.temple_entries WHERE temple_id=p_temple)
    ORDER BY twitch_id FOR NO KEY UPDATE;
  FOR entry IN SELECT * FROM collector.temple_entries WHERE temple_id=p_temple AND status='placed' LOOP
    PERFORM collector.escrow_release(entry.escrow_id);
  END LOOP;
  UPDATE collector.temple_entries SET status='returned', escrow_id=NULL WHERE temple_id=p_temple;
  UPDATE collector.temples SET status='cancelled', resolved_at=statement_timestamp(), version=version+1 WHERE id=p_temple;
  PERFORM pg_notify('collector_temple', json_build_object('id',p_temple,'event','cancelled')::text);
END;
$$;

-- The host corrupts one of their own cards with one of their orbs, without any modifier, and
-- every card placed undergoes the same movement. Replaying the same request returns the result.
CREATE OR REPLACE FUNCTION collector.temple_sacrifice(p_actor text, p_temple text, p_request uuid, p_uid integer, p_foil boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  session collector.temples%ROWTYPE;
  entry collector.temple_entries%ROWTYPE;
  host_result text;
  host_replacement integer;
  applied text;
  replacement integer;
  coins integer;
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' OR p_request IS NULL OR p_uid IS NULL OR p_foil IS NULL THEN
    RAISE EXCEPTION 'Invalid Temple sacrifice' USING ERRCODE='22023';
  END IF;
  SELECT * INTO session FROM collector.temples WHERE id=p_temple FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown Temple session' USING ERRCODE='P0002'; END IF;
  IF session.status='resolved' THEN
    IF session.host_request IS DISTINCT FROM p_request THEN
      RAISE EXCEPTION 'The Temple is already resolved' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('outcome',session.host_outcome,'resultUid',session.host_result_uid);
  END IF;
  IF session.status <> 'closed' THEN RAISE EXCEPTION 'Close the doors before the sacrifice' USING ERRCODE='P0001'; END IF;

  -- Every player involved, in a stable order, with the same lock as the other inventory writers.
  PERFORM 1 FROM collector.players
    WHERE twitch_id=p_actor OR twitch_id IN (SELECT player_id FROM collector.temple_entries WHERE temple_id=p_temple)
    ORDER BY twitch_id FOR NO KEY UPDATE;
  SELECT vaal_orbs INTO coins FROM collector.players WHERE twitch_id=p_actor;
  IF coins IS NULL OR coins=0 THEN RAISE EXCEPTION 'No Vaal Orb available' USING ERRCODE='P0001'; END IF;
  IF NOT EXISTS (SELECT 1 FROM collector.inventory i JOIN collector.cards c USING (uid) JOIN collector.sets s ON s.id=c.set_id
      WHERE i.player_id=p_actor AND i.uid=p_uid AND i.foil=p_foil AND i.quantity>0
        AND (c.set_id=session.set_id OR s.shared)) THEN
    RAISE EXCEPTION 'Card unavailable for corruption' USING ERRCODE='P0002';
  END IF;

  -- The host: the plain Altar odds, no Atlas Influence, no passive.
  SELECT a.applied_outcome, a.result_uid INTO host_result, host_replacement
    FROM collector.apply_outcome(p_actor, p_uid, p_foil, collector.roll_outcome(p_foil, false), session.set_id) a;
  UPDATE collector.players SET vaal_orbs=vaal_orbs-1 WHERE twitch_id=p_actor;
  INSERT INTO collector.corruptions(player_id,request_id,set_id,uid,foil,outcome,result_uid,source,temple_id)
    VALUES (p_actor,p_request,session.set_id,p_uid,p_foil,host_result,host_replacement,'temple_host',p_temple);

  FOR entry IN SELECT * FROM collector.temple_entries WHERE temple_id=p_temple AND status='placed' ORDER BY player_id LOOP
    PERFORM collector.escrow_release(entry.escrow_id);
    SELECT a.applied_outcome, a.result_uid INTO applied, replacement
      FROM collector.apply_outcome(entry.player_id, entry.uid, entry.foil, collector.temple_outcome(host_result, entry.foil), session.set_id) a;
    UPDATE collector.temple_entries SET status='resolved', escrow_id=NULL, outcome=applied, result_uid=replacement
      WHERE temple_id=p_temple AND player_id=entry.player_id;
    INSERT INTO collector.corruptions(player_id,request_id,set_id,uid,foil,outcome,result_uid,source,temple_id)
      VALUES (entry.player_id, md5('temple:' || p_temple || ':' || entry.player_id)::uuid, session.set_id,
        entry.uid, entry.foil, applied, replacement, 'temple', p_temple);
  END LOOP;

  UPDATE collector.temples SET status='resolved', resolved_at=statement_timestamp(), version=version+1,
    host_id=p_actor, host_request=p_request, host_uid=p_uid, host_foil=p_foil,
    host_outcome=host_result, host_result_uid=host_replacement
    WHERE id=p_temple;
  PERFORM pg_notify('collector_temple', json_build_object('id',p_temple,'event','resolved')::text);
  RETURN jsonb_build_object('outcome',host_result,'resultUid',host_replacement);
END;
$$;

-- The whole session, for its live page and its archive. Players are shown by their login.
CREATE OR REPLACE FUNCTION collector.temple_view(p_temple text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT jsonb_build_object(
    'id', t.id, 'status', t.status, 'version', t.version, 'setId', t.set_id,
    'openedAt', t.opened_at, 'closedAt', t.closed_at, 'resolvedAt', t.resolved_at,
    -- The streamer who opened it: the room shows his Altar before he has chosen his card.
    'openedBy', ap.login,
    'host', CASE WHEN t.host_id IS NULL THEN NULL ELSE jsonb_build_object(
      'playerId', t.host_id, 'login', hp.login, 'uid', t.host_uid, 'foil', t.host_foil,
      'outcome', t.host_outcome, 'resultUid', t.host_result_uid) END,
    'entries', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'playerId', e.player_id, 'login', p.login, 'uid', e.uid, 'foil', e.foil, 'status', e.status,
        'outcome', e.outcome, 'resultUid', e.result_uid, 'placedAt', e.placed_at) ORDER BY e.placed_at, e.player_id)
      FROM collector.temple_entries e JOIN collector.players p ON p.twitch_id=e.player_id
      WHERE e.temple_id=t.id), '[]'::jsonb))
  FROM collector.temples t LEFT JOIN collector.players hp ON hp.twitch_id=t.host_id
    LEFT JOIN collector.players ap ON ap.twitch_id=t.author
  WHERE t.id=p_temple
$$;

CREATE OR REPLACE FUNCTION collector.temple_list(p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT COALESCE(jsonb_agg(row ORDER BY (row->>'openedAt') DESC), '[]'::jsonb) FROM (
    SELECT jsonb_build_object('id', t.id, 'status', t.status, 'openedAt', t.opened_at, 'resolvedAt', t.resolved_at,
      'hostOutcome', t.host_outcome, 'hostLogin', hp.login,
      'entries', (SELECT count(*) FROM collector.temple_entries e WHERE e.temple_id=t.id AND e.status<>'returned')) AS row
    FROM collector.temples t LEFT JOIN collector.players hp ON hp.twitch_id=t.host_id
    ORDER BY t.opened_at DESC LIMIT LEAST(GREATEST(p_limit,1),200)
  ) sessions
$$;

REVOKE ALL ON FUNCTION collector.temple_open(text,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.temple_place(text,text,integer,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.temple_close(text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.temple_cancel(text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.temple_sacrifice(text,text,uuid,integer,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.temple_view(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.temple_list(integer) FROM PUBLIC;

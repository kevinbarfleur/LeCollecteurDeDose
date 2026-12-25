-- The gifts of the events seen from the admin, December 25, 2026: who took the card as it is, who Vaaled
-- it, and closing a gift for a while then opening it again. Additive.
-- Launching a gift stays out of the admin (db/neon/041_event_gifts.sql): what was never launched cannot
-- be opened from here.

-- Closed by an admin, until they open it again; the launch date is kept.
ALTER TABLE collector.event_gifts ADD COLUMN IF NOT EXISTS paused_at timestamptz;

CREATE OR REPLACE FUNCTION collector.event_gift_open(p_gift text, p_player text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM collector.event_gifts g WHERE g.id=p_gift AND statement_timestamp() < g.closes_at AND g.paused_at IS NULL
    AND (g.opened_at <= statement_timestamp() OR p_player = ANY(g.testers)))
$$;

-- For the page of the event, a gift closed by an admin is over: its link leads to the site, not to a 404.
CREATE OR REPLACE FUNCTION collector.event_gift_state(p_gift text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT CASE WHEN statement_timestamp() >= closes_at THEN 'over' WHEN opened_at <= statement_timestamp()
    THEN CASE WHEN paused_at IS NULL THEN 'open' ELSE 'over' END ELSE 'soon' END
  FROM collector.event_gifts WHERE id=p_gift
$$;

-- Every gift, the last to close first, with each choice, the latest first.
CREATE OR REPLACE FUNCTION collector.admin_event_gifts()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT jsonb_build_object(
    'players', (SELECT count(*)::int FROM collector.players),
    'gifts', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', g.id, 'openedAt', g.opened_at, 'closesAt', g.closes_at,
        'state', CASE WHEN statement_timestamp() >= g.closes_at THEN 'over'
          WHEN g.opened_at IS NULL OR g.opened_at > statement_timestamp() THEN 'soon'
          WHEN g.paused_at IS NOT NULL THEN 'paused' ELSE 'open' END,
        'claims', COALESCE((SELECT jsonb_agg(jsonb_build_object('playerId', c.player_id, 'login', COALESCE(p.login, a.login),
            'choice', c.choice, 'at', c.claimed_at) ORDER BY c.claimed_at DESC, c.player_id)
          FROM collector.event_gift_claims c LEFT JOIN collector.players p ON p.twitch_id=c.player_id
          LEFT JOIN collector.season_admin_accounts a ON a.twitch_id=c.player_id WHERE c.gift_id=g.id), '[]'))
      ORDER BY g.closes_at DESC, g.id) FROM collector.event_gifts g), '[]'))
$$;

CREATE OR REPLACE FUNCTION collector.admin_event_gift_pause(p_actor text, p_request uuid, p_gift text, p_paused boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  prior collector.admin_audit%ROWTYPE;
  body jsonb := jsonb_build_object('gift', p_gift, 'paused', p_paused);
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' OR p_request IS NULL OR p_gift IS NULL OR p_paused IS NULL THEN
    RAISE EXCEPTION 'Invalid gift request' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('collector:season-admin'));
  SELECT * INTO prior FROM collector.admin_audit WHERE request_id=p_request;
  IF FOUND THEN
    IF (prior.actor,prior.action,prior.payload) IS DISTINCT FROM (p_actor,'event_gift',body) THEN
      RAISE EXCEPTION 'Conflicting admin request' USING ERRCODE='22023';
    END IF;
    RETURN prior.result;
  END IF;
  UPDATE collector.event_gifts SET paused_at=CASE WHEN p_paused THEN COALESCE(paused_at, statement_timestamp()) END
    WHERE id=p_gift AND opened_at <= statement_timestamp() AND statement_timestamp() < closes_at;
  IF NOT FOUND THEN RAISE EXCEPTION 'The gift is not running' USING ERRCODE='22023'; END IF;
  INSERT INTO collector.admin_audit(request_id,actor,action,payload,result) VALUES (p_request,p_actor,'event_gift',body,body);
  RETURN body;
END;
$$;

REVOKE ALL ON FUNCTION collector.admin_event_gifts(),collector.admin_event_gift_pause(text,uuid,text,boolean) FROM PUBLIC;

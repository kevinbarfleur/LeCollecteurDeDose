-- The admin of season 2, beyond the player sheet (023):
-- - the pulse of the season for the overview (Temple, ascendancies, Marché, No Balls);
-- - the Temple: its sessions, and cancelling one that is stuck (the cards go back to their owners);
-- - the Marché: every open offer and the last trades, and withdrawing an offer;
-- - more lines of the bot editable in the admin: No Balls taunts and the Vaal Priest's !vaals.

-- ---- The pulse of the season ----
CREATE OR REPLACE FUNCTION collector.admin_season_pulse()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  WITH current AS (SELECT active_set AS set_id FROM collector.season WHERE singleton)
  SELECT jsonb_build_object(
    'temple', jsonb_build_object(
      'live', (SELECT jsonb_build_object('id', t.id, 'status', t.status, 'openedAt', t.opened_at, 'hostLogin', hp.login,
          'entries', (SELECT count(*)::int FROM collector.temple_entries e WHERE e.temple_id=t.id AND e.status<>'returned'))
        FROM collector.temples t LEFT JOIN collector.players hp ON hp.twitch_id=t.host_id
        WHERE t.status IN ('open','closed') ORDER BY t.opened_at DESC LIMIT 1),
      'week', (SELECT count(*)::int FROM collector.temples WHERE status='resolved' AND resolved_at > statement_timestamp() - interval '7 days')),
    'ascendancies', COALESCE((SELECT jsonb_object_agg(ascendancy, n) FROM (
        SELECT a.ascendancy, count(*)::int AS n FROM collector.player_ascendancies a, current WHERE a.set_id=current.set_id GROUP BY 1) worn), '{}'),
    'market', jsonb_build_object(
      'open', (SELECT count(*)::int FROM collector.trade_offers WHERE status='open'),
      'week', (SELECT count(*)::int FROM collector.trade_offers WHERE status='accepted' AND closed_at > statement_timestamp() - interval '7 days')),
    'noBalls', jsonb_build_object(
      'enabled', collector.setting('no_balls.enabled') >= 1,
      'players', (SELECT count(*)::int FROM collector.no_balls n, current WHERE n.set_id=current.set_id)))
$$;

-- ---- The Temple ----
-- The last sessions, the live one first, with who placed what.
CREATE OR REPLACE FUNCTION collector.admin_temples()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT COALESCE(jsonb_agg(row ORDER BY live DESC, opened DESC), '[]') FROM (
    SELECT t.status IN ('open','closed') AS live, t.opened_at AS opened, jsonb_build_object(
      'id', t.id, 'status', t.status, 'openedAt', t.opened_at, 'closedAt', t.closed_at, 'resolvedAt', t.resolved_at,
      'hostLogin', hp.login, 'hostUid', t.host_uid, 'hostOutcome', t.host_outcome,
      'entries', COALESCE((SELECT jsonb_agg(jsonb_build_object('login', p.login, 'uid', e.uid, 'foil', e.foil, 'status', e.status,
          'outcome', e.outcome) ORDER BY e.placed_at)
        FROM collector.temple_entries e JOIN collector.players p ON p.twitch_id=e.player_id WHERE e.temple_id=t.id), '[]')) AS row
    FROM collector.temples t LEFT JOIN collector.players hp ON hp.twitch_id=t.host_id
    ORDER BY t.status IN ('open','closed') DESC, t.opened_at DESC LIMIT 15) sessions
$$;

CREATE OR REPLACE FUNCTION collector.admin_temple_cancel(p_actor text, p_request uuid, p_temple text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  prior collector.admin_audit%ROWTYPE;
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' OR p_request IS NULL OR p_temple IS NULL THEN
    RAISE EXCEPTION 'Invalid Temple request' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('collector:season-admin'));
  SELECT * INTO prior FROM collector.admin_audit WHERE request_id=p_request;
  IF FOUND THEN RETURN prior.result; END IF;
  IF NOT EXISTS (SELECT 1 FROM collector.temples WHERE id=p_temple AND status IN ('open','closed')) THEN
    RAISE EXCEPTION 'The Temple cannot be cancelled' USING ERRCODE='22023';
  END IF;
  -- Every card placed goes back to its owner; the streamer's orbs were never spent.
  PERFORM collector.temple_cancel(p_actor, p_temple);
  INSERT INTO collector.admin_audit(request_id,actor,action,payload,result)
    VALUES (p_request,p_actor,'temple_cancel',jsonb_build_object('temple',p_temple),jsonb_build_object('cancelled',true));
  RETURN jsonb_build_object('cancelled',true);
END;
$$;

-- ---- The Marché ----
CREATE OR REPLACE FUNCTION collector.admin_market()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT jsonb_build_object(
    'offers', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', o.id, 'playerId', o.player_id, 'login', p.login, 'uid', o.uid, 'tier', o.tier,
        'createdAt', o.created_at, 'expiresAt', o.expires_at) ORDER BY o.created_at DESC)
      FROM collector.trade_offers o JOIN collector.players p ON p.twitch_id=o.player_id
      WHERE o.status='open' AND o.expires_at > statement_timestamp()), '[]'),
    'trades', COALESCE((SELECT jsonb_agg(row ORDER BY (row->>'closedAt') DESC) FROM (
      SELECT jsonb_build_object('id', o.id, 'login', p.login, 'uid', o.uid, 'partner', pp.login, 'partnerUid', o.partner_uid, 'tier', o.tier,
        'closedAt', o.closed_at) AS row
      FROM collector.trade_offers o JOIN collector.players p ON p.twitch_id=o.player_id LEFT JOIN collector.players pp ON pp.twitch_id=o.partner_id
      WHERE o.status='accepted' ORDER BY o.closed_at DESC LIMIT 30) trades), '[]'))
$$;

-- ---- Lines of the bot ----
-- The kinds the admin edits, and the values each may use.
CREATE OR REPLACE FUNCTION collector.bot_line_tokens(p_kind text)
RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_kind
    WHEN 'karui_shield' THEN ARRAY['username']
    WHEN 'explorer_ward' THEN ARRAY['username']
    WHEN 'no_balls_orbs' THEN ARRAY['count']
    WHEN 'no_balls_gauge' THEN ARRAY['level','points']
    WHEN 'priest_claim' THEN ARRAY['count','bonus','balance']
  END
$$;

CREATE OR REPLACE FUNCTION collector.admin_set_ascendancy_lines(p_actor text, p_request uuid, p_kind text, p_lines text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  prior collector.admin_audit%ROWTYPE;
  body jsonb := jsonb_build_object('kind',p_kind,'lines',p_lines);
  output jsonb := jsonb_build_object('updated',true);
  tokens text[] := collector.bot_line_tokens(p_kind);
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' OR p_request IS NULL OR tokens IS NULL
      OR p_lines IS NULL OR cardinality(p_lines) NOT BETWEEN 1 AND 12
      OR (SELECT count(DISTINCT v) FROM unnest(p_lines) AS v) <> cardinality(p_lines)
      OR EXISTS(SELECT 1 FROM unnest(p_lines) AS v
        WHERE v IS NULL OR length(btrim(v)) NOT BETWEEN 1 AND 260 OR v ~ '[[:cntrl:]]'
          -- every {value} must be one the kind knows; no stray brace
          OR EXISTS (SELECT 1 FROM regexp_matches(v, '\{([A-Za-z]+)\}', 'g') AS m WHERE NOT (m[1] = ANY(tokens)))
          OR regexp_replace(v, '\{[A-Za-z]+\}', '', 'g') ~ '[{}]') THEN
    RAISE EXCEPTION 'Invalid ascendancy lines' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('collector:season-admin'));
  SELECT * INTO prior FROM collector.admin_audit WHERE request_id=p_request;
  IF FOUND THEN
    IF (prior.actor,prior.action,prior.payload) IS DISTINCT FROM (p_actor,'ascendancy_lines',body) THEN
      RAISE EXCEPTION 'Conflicting admin request' USING ERRCODE='22023';
    END IF;
    RETURN prior.result;
  END IF;
  DELETE FROM collector.ascendancy_lines WHERE kind=p_kind;
  INSERT INTO collector.ascendancy_lines(kind,line) SELECT p_kind, btrim(v) FROM unnest(p_lines) AS v;
  INSERT INTO collector.admin_audit(request_id,actor,action,payload,result)
    VALUES(p_request,p_actor,'ascendancy_lines',body,output);
  RETURN output;
END
$$;

-- Default lines, in the site's plain tone (docs/TON.md); never over what an admin wrote.
INSERT INTO collector.ascendancy_lines(kind,line)
SELECT v.kind, v.line FROM (VALUES
  ('no_balls_orbs', 'Orbes de Vaal en attente : {count}. Elles attendent toujours leur moment.'),
  ('no_balls_orbs', 'Orbes de Vaal dans la poche : {count}. Et toujours rien sur l’Autel.'),
  ('no_balls_gauge', 'No Balls {level} · {points} points. L’Autel t’attend.'),
  ('no_balls_gauge', 'No Balls {level}, {points} points. Une Vaal, juste une.'),
  ('priest_claim', 'reçoit {count} orbes de Vaal, plus {bonus} pour le Vaal Priest. Réserve : {balance}.')
) AS v(kind, line)
WHERE NOT EXISTS (SELECT 1 FROM collector.ascendancy_lines l WHERE l.kind=v.kind);

REVOKE ALL ON FUNCTION collector.admin_season_pulse() FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_temples() FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_temple_cancel(text,uuid,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_market() FROM PUBLIC;

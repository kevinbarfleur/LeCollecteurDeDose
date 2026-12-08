-- The Temple's room (6 December 2026).
-- temple_view tells who opened the session (openedBy): the players see the streamer's Altar
-- before he has chosen his card. temple_sacrifice accepts an outcome imposed for the length of
-- its transaction (collector.test_outcome): the site only sets it in development, for rehearsals.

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

-- The Temple: only the host's Vaal lowers a gauge.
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
  gauge record;
  forced text;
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

  -- The host: the plain Altar odds, no Atlas Influence, no passive. A test may impose the outcome
  -- for the length of its transaction (collector.test_outcome); the site only does so in development.
  forced := nullif(current_setting('collector.test_outcome', true), '');
  IF forced IS NOT NULL AND forced <> ALL (CASE WHEN p_foil THEN ARRAY['synthesised','lose_foil','destroyed']
      ELSE ARRAY['nothing','foil','destroyed','transform','duplicate'] END) THEN
    RAISE EXCEPTION 'Invalid test outcome' USING ERRCODE='22023';
  END IF;
  SELECT a.applied_outcome, a.result_uid INTO host_result, host_replacement
    FROM collector.apply_outcome(p_actor, p_uid, p_foil, COALESCE(forced, collector.roll_outcome(p_foil, false)), session.set_id) a;
  UPDATE collector.players SET vaal_orbs=vaal_orbs-1 WHERE twitch_id=p_actor;
  -- The host spends a real orb: their gauge drops. The free placements never touch the gauges.
  SELECT * INTO gauge FROM collector.no_balls_debit(p_actor, statement_timestamp());
  INSERT INTO collector.corruptions(player_id,request_id,set_id,uid,foil,outcome,result_uid,source,temple_id,no_balls_before,no_balls_after)
    VALUES (p_actor,p_request,session.set_id,p_uid,p_foil,host_result,host_replacement,'temple_host',p_temple,gauge.before_points,gauge.after_points);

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

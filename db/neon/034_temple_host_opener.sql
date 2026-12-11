-- The Temple's host is the admin who opened the session, not every admin of the season: another
-- admin (a moderator, the owner testing) takes part like any player and places a card. The same
-- function as in 016_temple_room.sql, which now also gives the opener's account (openedById); the
-- site compares it with the viewer (server/api/sets/temple/[id].get.ts).

CREATE OR REPLACE FUNCTION collector.temple_view(p_temple text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT jsonb_build_object(
    'id', t.id, 'status', t.status, 'version', t.version, 'setId', t.set_id,
    'openedAt', t.opened_at, 'closedAt', t.closed_at, 'resolvedAt', t.resolved_at,
    -- The streamer who opened it: the room shows his Altar before he has chosen his card.
    'openedBy', ap.login,
    -- and their account: only they host the session, the other admins take part like any player.
    'openedById', t.author,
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

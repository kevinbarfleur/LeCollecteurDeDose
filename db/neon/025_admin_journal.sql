-- The admin log as the admin reads it: who did what, to whom, and what changed. The logins come
-- from the admin accounts and the players; the payload and result say the rest.
CREATE OR REPLACE FUNCTION collector.admin_journal(p_limit integer DEFAULT 120)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT COALESCE(jsonb_agg(row ORDER BY at DESC), '[]') FROM (
    SELECT a.created_at AS at, jsonb_build_object(
      'requestId', a.request_id, 'action', a.action, 'at', a.created_at,
      'actor', a.actor, 'actorLogin', COALESCE(sa.login, ap.login),
      'player', COALESCE(a.payload->>'playerId', a.payload->>'player', a.payload->>'twitchId'), 'playerLogin', tp.login,
      'payload', a.payload, 'result', a.result) AS row
    FROM collector.admin_audit a
    LEFT JOIN collector.season_admin_accounts sa ON sa.twitch_id=a.actor
    LEFT JOIN collector.players ap ON ap.twitch_id=a.actor
    LEFT JOIN collector.players tp ON tp.twitch_id=COALESCE(a.payload->>'playerId', a.payload->>'player', a.payload->>'twitchId')
    ORDER BY a.created_at DESC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 120), 1), 300)) entries
$$;

REVOKE ALL ON FUNCTION collector.admin_journal(integer) FROM PUBLIC;

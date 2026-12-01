CREATE OR REPLACE FUNCTION collector.admin_overview() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  WITH season_window AS (
    SELECT active_set, collector.game_day(now()) AS today
    FROM collector.season WHERE singleton
  ), openings AS (
    SELECT o.period, o.player_id, o.packs
    FROM collector.openings o JOIN season_window w ON o.set_id=w.active_set
    WHERE o.period BETWEEN w.today - 6 AND w.today AND o.packs > 0
  ), rituals AS (
    SELECT c.player_id
    FROM collector.corruptions c JOIN season_window w ON c.set_id=w.active_set
    WHERE c.created_at >= ((w.today - 6)::timestamp AT TIME ZONE 'Europe/Paris')
      AND c.created_at < ((w.today + 1)::timestamp AT TIME ZONE 'Europe/Paris')
  ), players AS (
    SELECT player_id FROM openings
    UNION
    SELECT player_id FROM rituals
  ), daily AS (
    SELECT w.today - days.offset_day AS day, COALESCE(sum(o.packs),0)::integer AS packs
    FROM season_window w
    CROSS JOIN generate_series(0,6) AS days(offset_day)
    LEFT JOIN openings o ON o.period = w.today - days.offset_day
    GROUP BY w.today - days.offset_day
  )
  SELECT jsonb_build_object(
    'activePlayers', (SELECT count(*) FROM players),
    'boosters', (SELECT COALESCE(sum(packs),0) FROM openings),
    'rituals', (SELECT count(*) FROM rituals),
    'days', COALESCE((SELECT jsonb_agg(jsonb_build_object('day', to_char(day, 'YYYY-MM-DD'), 'packs', packs) ORDER BY day) FROM daily),'[]'::jsonb)
  )
$$;

REVOKE ALL ON FUNCTION collector.admin_overview() FROM PUBLIC;

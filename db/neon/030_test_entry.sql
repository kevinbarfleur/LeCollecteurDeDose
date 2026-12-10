-- A test may impose the entry a pool draws (Perandus Gambler, Kalguuran Explorer) for the length of
-- its transaction (collector.test_entry: the id of an entry). Only the build of the end-to-end tests
-- sets it, for the accounts of the tests (server/api/sets/gambler.post.ts, explorer.post.ts); the
-- deployed site never does. An id the pool does not have is ignored and the draw stays random.
CREATE OR REPLACE FUNCTION collector.draw_pool_entry(p_pool text)
RETURNS jsonb LANGUAGE sql VOLATILE SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT entry FROM (
    (SELECT jsonb_build_object('id',id,'label',label,'line',line,'effect',effect,'amount',amount,'params',params) AS entry, 0 AS rank
      FROM collector.effect_pool_entries
      WHERE pool_id=p_pool AND id=nullif(current_setting('collector.test_entry', true), '')
      LIMIT 1)
    UNION ALL
    (SELECT jsonb_build_object('id',id,'label',label,'line',line,'effect',effect,'amount',amount,'params',params), 1
      FROM collector.effect_pool_entries WHERE pool_id=p_pool AND weight>0
      ORDER BY -ln(1-random())/weight, position LIMIT 1)
  ) drawn ORDER BY rank LIMIT 1
$$;

-- Karui Guardian: when the last shield of the player broke, and on what (an Altar corruption or a
-- chat event). The page of the ascendancy plays the shattering once, the next time the player stands
-- before the stelae (components/ascendancy/AscendancyPower.vue).

CREATE OR REPLACE FUNCTION collector.karui_last_break(p_player text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT jsonb_build_object('at', s.consumed_at, 'by', s.consumed_by)
  FROM collector.karui_shields s
  WHERE s.player_id = p_player AND s.consumed_at IS NOT NULL
  ORDER BY s.consumed_at DESC
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION collector.karui_last_break(text) FROM PUBLIC;

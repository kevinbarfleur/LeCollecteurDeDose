-- The bot says in the chat when the streamer closes the doors of the Temple, as it already does when a
-- session opens, is cancelled or ends (twitch-bot/season-temple.mjs). The same function as in
-- 011_temple.sql, which now tells the bot (NOTIFY collector_temple, event 'closed'), once: closing
-- doors already closed changes nothing and says nothing.
CREATE OR REPLACE FUNCTION collector.temple_close(p_actor text, p_temple text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' THEN RAISE EXCEPTION 'Invalid Temple request' USING ERRCODE='22023'; END IF;
  UPDATE collector.temples SET status='closed', closed_at=statement_timestamp(), version=version+1
    WHERE id=p_temple AND status='open';
  IF FOUND THEN
    PERFORM pg_notify('collector_temple', json_build_object('id',p_temple,'event','closed')::text);
  ELSIF NOT EXISTS (SELECT 1 FROM collector.temples WHERE id=p_temple AND status='closed') THEN
    RAISE EXCEPTION 'The Temple cannot be closed' USING ERRCODE='P0001';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION collector.temple_close(text,text) FROM PUBLIC;

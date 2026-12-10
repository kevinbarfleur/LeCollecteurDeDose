-- Vaal Priest: record the bonus of the first claim of the day on the claim itself, so the bot can
-- announce it in its answer to !vaals. The signature of claim_vaals is unchanged: every migration is
-- replayed by `npm run db:admin`, and 013 must still be able to replace the function.

ALTER TABLE collector.vaal_claims ADD COLUMN IF NOT EXISTS bonus integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION collector.claim_vaals(p_event text, p_player text, p_login text, p_requested integer)
RETURNS TABLE(batches integer, balance integer) LANGUAGE plpgsql AS $$
DECLARE
  today date := collector.game_day(statement_timestamp());
  recorded collector.vaal_claims%ROWTYPE;
  granted integer;
  extra integer := 0;
BEGIN
  IF nullif(p_event,'') IS NULL OR nullif(p_player,'') IS NULL OR nullif(p_login,'') IS NULL
    OR p_requested IS NULL OR p_requested NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'Invalid Vaal claim' USING ERRCODE='22023';
  END IF;
  INSERT INTO collector.players(twitch_id,login,login_observed_at)
    VALUES (p_player,lower(p_login),statement_timestamp())
    ON CONFLICT (twitch_id) DO NOTHING;
  PERFORM 1 FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  SELECT * INTO recorded FROM collector.vaal_claims WHERE event_id=p_event;
  IF FOUND THEN
    IF recorded.player_id<>p_player THEN
      RAISE EXCEPTION 'Vaal claim belongs to another account' USING ERRCODE='22023';
    END IF;
    granted := recorded.batches;
  ELSE
    SELECT LEAST(p_requested, GREATEST(0, 5 + COALESCE((SELECT vaals FROM collector.admin_quota_bonus WHERE player_id=p_player AND period=today),0)-COALESCE(sum(c.batches),0))) INTO granted
      FROM collector.vaal_claims c WHERE c.player_id=p_player AND c.period=today;
    IF granted > 0
      AND NOT EXISTS (SELECT 1 FROM collector.vaal_claims c WHERE c.player_id=p_player AND c.period=today AND c.batches>0)
      AND collector.current_ascendancy(p_player)='vaal_priest' THEN
      extra := collector.setting('priest.daily_bonus')::integer;
    END IF;
    INSERT INTO collector.vaal_claims(event_id,player_id,period,batches,bonus) VALUES (p_event,p_player,today,granted,extra);
    UPDATE collector.players SET vaal_orbs=vaal_orbs+granted*5+extra,
      login=CASE WHEN login_observed_at<statement_timestamp() THEN lower(p_login) ELSE login END,
      login_observed_at=GREATEST(login_observed_at,statement_timestamp())
      WHERE twitch_id=p_player;
  END IF;
  RETURN QUERY SELECT granted,vaal_orbs FROM collector.players WHERE twitch_id=p_player;
END;
$$;

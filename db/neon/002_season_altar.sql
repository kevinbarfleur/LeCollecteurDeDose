ALTER TABLE collector.players ADD COLUMN IF NOT EXISTS vaal_orbs integer NOT NULL DEFAULT 0 CHECK (vaal_orbs >= 0);
ALTER TABLE collector.players ADD COLUMN IF NOT EXISTS atlas_influence boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS collector.vaal_claims (
  event_id text PRIMARY KEY,
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  period date NOT NULL,
  batches integer NOT NULL CHECK (batches BETWEEN 0 AND 5)
);
CREATE INDEX IF NOT EXISTS vaal_claims_player_period ON collector.vaal_claims(player_id, period);

CREATE TABLE IF NOT EXISTS collector.synthesised_inventory (
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  uid integer NOT NULL REFERENCES collector.cards(uid),
  quantity integer NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (player_id, uid)
);

CREATE TABLE IF NOT EXISTS collector.corruptions (
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  request_id uuid NOT NULL,
  set_id text NOT NULL REFERENCES collector.sets(id),
  uid integer NOT NULL REFERENCES collector.cards(uid),
  foil boolean NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('nothing','foil','destroyed','transform','duplicate','synthesised','lose_foil')),
  result_uid integer REFERENCES collector.cards(uid),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, request_id)
);
CREATE INDEX IF NOT EXISTS corruptions_set_created ON collector.corruptions(set_id, created_at DESC);
ALTER TABLE collector.corruptions ADD COLUMN IF NOT EXISTS replay_id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS corruptions_replay ON collector.corruptions(replay_id);

CREATE TABLE IF NOT EXISTS collector.chat_events (
  id text PRIMARY KEY,
  channel text NOT NULL,
  scenario text NOT NULL,
  source text NOT NULL CHECK (source IN ('automatic','manual')),
  applied_at timestamptz NOT NULL DEFAULT now(),
  summary text NOT NULL
);
CREATE INDEX IF NOT EXISTS chat_events_channel_time ON collector.chat_events(channel, applied_at DESC);
CREATE TABLE IF NOT EXISTS collector.chat_event_players (
  event_id text NOT NULL REFERENCES collector.chat_events(id),
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  PRIMARY KEY (event_id, player_id)
);

CREATE OR REPLACE FUNCTION collector.claim_vaals(p_event text, p_player text, p_login text, p_requested integer)
RETURNS TABLE(batches integer, balance integer) LANGUAGE plpgsql AS $$
DECLARE
  today date := collector.game_day(statement_timestamp());
  recorded collector.vaal_claims%ROWTYPE;
  granted integer;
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
    SELECT LEAST(p_requested, GREATEST(0, 5-COALESCE(sum(c.batches),0))) INTO granted
      FROM collector.vaal_claims c WHERE c.player_id=p_player AND c.period=today;
    INSERT INTO collector.vaal_claims VALUES (p_event,p_player,today,granted);
    UPDATE collector.players SET vaal_orbs=vaal_orbs+granted*5,
      login=CASE WHEN login_observed_at<statement_timestamp() THEN lower(p_login) ELSE login END,
      login_observed_at=GREATEST(login_observed_at,statement_timestamp())
      WHERE twitch_id=p_player;
  END IF;
  RETURN QUERY SELECT granted,vaal_orbs FROM collector.players WHERE twitch_id=p_player;
END;
$$;

CREATE OR REPLACE FUNCTION collector.corrupt_card(p_player text, p_request uuid, p_uid integer, p_foil boolean)
RETURNS collector.corruptions LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  current_set text;
  record collector.corruptions%ROWTYPE;
  coins integer;
  atlas boolean;
  roll double precision;
  result text;
  replacement integer;
BEGIN
  IF p_request IS NULL OR p_uid IS NULL OR p_foil IS NULL THEN
    RAISE EXCEPTION 'Invalid corruption' USING ERRCODE='22023';
  END IF;
  -- The same player lock is shared with booster openings and Vaal grants.
  SELECT vaal_orbs,atlas_influence INTO coins,atlas FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No Vaal Orb available' USING ERRCODE='P0001'; END IF;
  SELECT * INTO record FROM collector.corruptions WHERE player_id=p_player AND request_id=p_request;
  IF FOUND THEN
    IF (record.uid,record.foil) IS DISTINCT FROM (p_uid,p_foil) THEN
      RAISE EXCEPTION 'Conflicting corruption request' USING ERRCODE='22023';
    END IF;
    RETURN record;
  END IF;
  IF coins=0 THEN RAISE EXCEPTION 'No Vaal Orb available' USING ERRCODE='P0001'; END IF;
  SELECT active_set INTO STRICT current_set FROM collector.season WHERE singleton FOR SHARE;
  IF NOT EXISTS (SELECT 1 FROM collector.inventory i JOIN collector.cards c USING (uid)
      JOIN collector.sets s ON s.id=c.set_id
      WHERE i.player_id=p_player AND i.uid=p_uid AND i.foil=p_foil AND i.quantity>0
        AND (c.set_id=current_set OR s.shared)) THEN
    RAISE EXCEPTION 'Card unavailable for corruption' USING ERRCODE='P0002';
  END IF;

  roll := random();
  IF p_foil THEN
    result := CASE WHEN roll<.1 THEN 'synthesised' WHEN roll<.6 THEN 'lose_foil' ELSE 'destroyed' END;
  ELSE
    result := CASE WHEN roll < CASE WHEN atlas THEN .3 ELSE .4 END THEN 'nothing' WHEN roll<.6 THEN 'foil'
      WHEN roll<.75 THEN 'destroyed' WHEN roll<.9 THEN 'transform' ELSE 'duplicate' END;
  END IF;
  IF result='transform' THEN
    SELECT c.uid INTO replacement FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id
      WHERE c.uid<>p_uid AND c.enabled AND (c.set_id=current_set OR s.shared)
      ORDER BY -ln(1-random())/c.weight LIMIT 1;
    IF replacement IS NULL THEN result := 'nothing'; END IF;
  END IF;
  IF result NOT IN ('nothing','duplicate') THEN
    UPDATE collector.inventory SET quantity=quantity-1 WHERE player_id=p_player AND uid=p_uid AND foil=p_foil;
    DELETE FROM collector.inventory WHERE player_id=p_player AND uid=p_uid AND foil=p_foil AND quantity=0;
  END IF;
  IF result IN ('foil','lose_foil','transform','duplicate') THEN
    INSERT INTO collector.inventory(player_id,uid,foil,quantity)
      VALUES (p_player,COALESCE(replacement,p_uid),result='foil',1)
      ON CONFLICT (player_id,uid,foil) DO UPDATE SET quantity=collector.inventory.quantity+1;
  ELSIF result='synthesised' THEN
    INSERT INTO collector.synthesised_inventory VALUES(p_player,p_uid,1)
      ON CONFLICT (player_id,uid) DO UPDATE SET quantity=collector.synthesised_inventory.quantity+1;
  END IF;
  UPDATE collector.players SET vaal_orbs=vaal_orbs-1, atlas_influence=atlas_influence AND p_foil WHERE twitch_id=p_player;
  INSERT INTO collector.corruptions(player_id,request_id,set_id,uid,foil,outcome,result_uid)
    VALUES(p_player,p_request,current_set,p_uid,p_foil,result,replacement) RETURNING * INTO record;
  RETURN record;
END;
$$;

REVOKE EXECUTE ON FUNCTION collector.corrupt_card(text,uuid,integer,boolean) FROM PUBLIC;

-- Vaal or No Balls: a gauge that fills one point per hour without corrupting a card, empties by
-- 25 points at each real Vaal, and lowers the foil chance of boosters level by level.
-- Spec: docs/VAAL_OR_NO_BALLS.md. Every number is a game setting (section no_balls).

INSERT INTO collector.game_settings AS s (key,section,position,label,help,unit,total_group,value,default_value,minimum,maximum)
SELECT key,'no_balls',position,label,help,unit,NULL,default_value,default_value,minimum,maximum FROM (VALUES
  ('no_balls.enabled',10,'Jauge · activée','1 : la jauge tourne et ses malus s’appliquent. 0 : tout est suspendu.','count',0,0,1),
  ('no_balls.points_per_hour',11,'Jauge · points par heure','Gagnés à chaque heure où l’Autel est ouvert, jusqu’à 100.','points',1,0,10),
  ('no_balls.vaal_debit',12,'Jauge · baisse par Vaal','Retirée à chaque corruption qui consomme une orbe.','points',25,0,100),
  ('no_balls.level1',20,'Niveau I · seuil','','points',25,0,100),
  ('no_balls.level2',21,'Niveau II · seuil','','points',50,0,100),
  ('no_balls.level3',22,'Niveau III · seuil','','points',75,0,100),
  ('no_balls.multiplier1',30,'Niveau I · chance de foil conservée','Part de la chance de foil des boosters qui reste au niveau I.','percent',85,0,100),
  ('no_balls.multiplier2',31,'Niveau II · chance de foil conservée','','percent',70,0,100),
  ('no_balls.multiplier3',32,'Niveau III · chance de foil conservée','','percent',55,0,100),
  ('no_balls.taunt_level',40,'Piques · à partir du niveau','Une pique peut suivre !boosters à partir de ce niveau.','count',2,1,3),
  ('no_balls.taunt_player_days',41,'Piques · délai par joueur','Au plus une pique par joueur sur cette durée.','days',7,1,60),
  ('no_balls.taunt_channel_hours',42,'Piques · délai par chaîne','Au plus une pique sur la chaîne sur cette durée.','hours',2,0,48)
) AS seed(key,position,label,help,unit,default_value,minimum,maximum)
ON CONFLICT (key) DO UPDATE SET section=EXCLUDED.section, position=EXCLUDED.position, label=EXCLUDED.label,
  help=EXCLUDED.help, unit=EXCLUDED.unit, default_value=EXCLUDED.default_value,
  minimum=EXCLUDED.minimum, maximum=EXCLUDED.maximum,
  value=LEAST(GREATEST(s.value,EXCLUDED.minimum),EXCLUDED.maximum);

-- While the Altar is officially closed, the gauge stands still.
CREATE TABLE IF NOT EXISTS collector.altar_closures (
  closed_at timestamptz PRIMARY KEY,
  reopened_at timestamptz,
  CHECK (reopened_at IS NULL OR reopened_at >= closed_at)
);
INSERT INTO collector.altar_closures(closed_at)
  SELECT statement_timestamp() FROM collector.admin_settings
  WHERE singleton AND NOT altar_open AND NOT EXISTS (SELECT 1 FROM collector.altar_closures WHERE reopened_at IS NULL);

CREATE OR REPLACE FUNCTION collector.record_altar_closure() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.altar_open AND NOT NEW.altar_open THEN
    INSERT INTO collector.altar_closures(closed_at) VALUES (clock_timestamp()) ON CONFLICT DO NOTHING;
  ELSIF NOT OLD.altar_open AND NEW.altar_open THEN
    UPDATE collector.altar_closures SET reopened_at=clock_timestamp() WHERE reopened_at IS NULL;
  END IF;
  RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER record_altar_closure AFTER UPDATE OF altar_open ON collector.admin_settings
  FOR EACH ROW EXECUTE FUNCTION collector.record_altar_closure();

-- Hours between two instants during which the Altar was open.
CREATE OR REPLACE FUNCTION collector.open_hours(p_from timestamptz, p_to timestamptz)
RETURNS numeric LANGUAGE sql STABLE AS $$
  SELECT GREATEST(0, (extract(epoch FROM p_to - p_from) - COALESCE((
    SELECT sum(extract(epoch FROM LEAST(COALESCE(c.reopened_at, p_to), p_to) - GREATEST(c.closed_at, p_from)))
    FROM collector.altar_closures c
    WHERE c.closed_at < p_to AND COALESCE(c.reopened_at, p_to) > p_from), 0)) / 3600)::numeric
$$;

-- One gauge per player and per season. It starts at the first booster opened once it is enabled.
CREATE TABLE IF NOT EXISTS collector.no_balls (
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  set_id text NOT NULL REFERENCES collector.sets(id),
  points numeric NOT NULL CHECK (points BETWEEN 0 AND 100),
  measured_at timestamptz NOT NULL,
  started_at timestamptz NOT NULL,
  -- The highest value ever reached: the Karui Guardian unlocks at No Balls II.
  peak numeric NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, set_id)
);

ALTER TABLE collector.corruptions ADD COLUMN IF NOT EXISTS no_balls_before numeric;
ALTER TABLE collector.corruptions ADD COLUMN IF NOT EXISTS no_balls_after numeric;

CREATE OR REPLACE FUNCTION collector.no_balls_points(p_player text, p_at timestamptz)
RETURNS numeric LANGUAGE sql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT LEAST(100, n.points + collector.open_hours(n.measured_at, p_at) * collector.setting('no_balls.points_per_hour'))
  FROM collector.no_balls n JOIN collector.season s ON s.singleton AND s.active_set=n.set_id
  WHERE n.player_id=p_player
$$;

CREATE OR REPLACE FUNCTION collector.no_balls_level(p_points numeric)
RETURNS integer LANGUAGE sql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT CASE
    WHEN p_points IS NULL THEN 0
    WHEN p_points >= collector.setting('no_balls.level3') THEN 3
    WHEN p_points >= collector.setting('no_balls.level2') THEN 2
    WHEN p_points >= collector.setting('no_balls.level1') THEN 1
    ELSE 0 END
$$;

-- The share of the foil chance a player keeps right now (1 when the gauge does not apply).
CREATE OR REPLACE FUNCTION collector.no_balls_multiplier(p_player text, p_at timestamptz)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT CASE
    WHEN collector.setting('no_balls.enabled') < 1 OR NOT (SELECT altar_open FROM collector.admin_settings WHERE singleton) THEN 1
    ELSE COALESCE(CASE collector.no_balls_level(collector.no_balls_points(p_player, p_at))
      WHEN 1 THEN collector.setting('no_balls.multiplier1') / 100
      WHEN 2 THEN collector.setting('no_balls.multiplier2') / 100
      WHEN 3 THEN collector.setting('no_balls.multiplier3') / 100
      ELSE 1 END, 1) END
$$;

CREATE OR REPLACE FUNCTION collector.no_balls_status(p_player text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  now_at timestamptz := statement_timestamp();
  current numeric := collector.no_balls_points(p_player, now_at);
  level integer := collector.no_balls_level(current);
  open boolean := (SELECT altar_open FROM collector.admin_settings WHERE singleton);
  rate numeric := collector.setting('no_balls.points_per_hour');
  next_threshold numeric := CASE level WHEN 0 THEN collector.setting('no_balls.level1')
    WHEN 1 THEN collector.setting('no_balls.level2') WHEN 2 THEN collector.setting('no_balls.level3') END;
BEGIN
  RETURN jsonb_build_object(
    'enabled', collector.setting('no_balls.enabled') >= 1,
    'started', current IS NOT NULL,
    'points', COALESCE(current, 0),
    'level', level,
    'multiplier', collector.no_balls_multiplier(p_player, now_at),
    'open', open,
    'nextThreshold', next_threshold,
    'hoursToNext', CASE WHEN current IS NULL OR next_threshold IS NULL OR NOT open OR rate <= 0 THEN NULL
      ELSE GREATEST(0, (next_threshold - current) / rate) END,
    'vaalDebit', collector.setting('no_balls.vaal_debit'),
    'pointsPerHour', rate,
    'thresholds', jsonb_build_array(collector.setting('no_balls.level1'), collector.setting('no_balls.level2'), collector.setting('no_balls.level3')),
    'multipliers', jsonb_build_array(collector.setting('no_balls.multiplier1') / 100, collector.setting('no_balls.multiplier2') / 100,
      collector.setting('no_balls.multiplier3') / 100),
    -- The foil chance of a booster card by tier, as drawn in collector.open_packs_at below: keep both in step.
    'boosterFoil', jsonb_build_object('T0', 1, 'T1', 5, 'T2', 8, 'T3', 10),
    'peak', GREATEST(COALESCE(current, 0), COALESCE((SELECT n.peak FROM collector.no_balls n
      JOIN collector.season s ON s.singleton AND s.active_set=n.set_id WHERE n.player_id=p_player), 0)));
END;
$$;

-- Lowers the gauge after a real corruption. Returns the values before and after, or nulls when
-- the gauge does not apply. The caller holds the player lock.
CREATE OR REPLACE FUNCTION collector.no_balls_debit(p_player text, p_at timestamptz, OUT before_points numeric, OUT after_points numeric)
LANGUAGE plpgsql VOLATILE SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  IF collector.setting('no_balls.enabled') < 1 THEN RETURN; END IF;
  before_points := collector.no_balls_points(p_player, p_at);
  IF before_points IS NULL THEN RETURN; END IF;
  after_points := GREATEST(0, before_points - collector.setting('no_balls.vaal_debit'));
  UPDATE collector.no_balls n SET points=after_points, measured_at=p_at, peak=GREATEST(n.peak, before_points)
    FROM collector.season s WHERE s.singleton AND s.active_set=n.set_id AND n.player_id=p_player;
END;
$$;

-- Boosters: the gauge starts at the first opening once enabled, and its level (frozen for the
-- whole batch) lowers only the finish of each card drawn. Gifts of the admin keep their odds.
CREATE OR REPLACE FUNCTION collector.open_packs_at(p_event text, p_player text, p_login text, p_requested integer, p_time timestamptz)
RETURNS SETOF collector.draws LANGUAGE plpgsql AS $$
DECLARE
  current_set text;
  usage_day date := collector.game_day(p_time);
  granted integer;
  previous_player text;
  picked collector.cards%ROWTYPE;
  shiny boolean;
  keep numeric := 1;
BEGIN
  IF p_time IS NULL OR p_event IS NULL OR p_event = '' OR p_player IS NULL OR p_player = '' OR
     p_login IS NULL OR p_login = '' OR p_requested IS NULL OR p_requested NOT BETWEEN 1 AND 10 THEN
    RAISE EXCEPTION 'Invalid opening request';
  END IF;
  INSERT INTO collector.players (twitch_id,login,login_observed_at) VALUES (p_player,lower(p_login),p_time)
    ON CONFLICT (twitch_id) DO NOTHING;
  -- Serialize claims for this Twitch account, including concurrent deliveries of the same event.
  PERFORM 1 FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  SELECT player_id INTO previous_player FROM collector.openings WHERE event_id=p_event;
  IF FOUND THEN
    IF previous_player <> p_player THEN RAISE EXCEPTION 'Conflicting Twitch event'; END IF;
  ELSE
    -- A replay or late purchase bearing a former login must not undo a rename.
    UPDATE collector.players SET login=lower(p_login), login_observed_at=p_time
      WHERE twitch_id=p_player AND login_observed_at<p_time;
    PERFORM 1 FROM collector.season FOR SHARE;
    SELECT s.id INTO STRICT current_set FROM collector.season_history h
      JOIN collector.sets s ON s.id=h.set_id WHERE h.effective_at<=p_time
      ORDER BY h.effective_at DESC LIMIT 1;
    IF EXISTS (SELECT 1 FROM collector.sets WHERE id=current_set AND shared) THEN
      RAISE EXCEPTION 'A shared card pool cannot be the active season';
    END IF;
    granted := LEAST(p_requested, collector.remaining_packs(p_player,p_time));
    INSERT INTO collector.openings (event_id,player_id,set_id,period,packs,opened_at)
      VALUES (p_event,p_player,current_set,usage_day,granted,p_time);
    IF granted > 0 AND collector.setting('no_balls.enabled') >= 1 THEN
      INSERT INTO collector.no_balls(player_id,set_id,points,measured_at,started_at)
        VALUES (p_player,current_set,0,p_time,p_time) ON CONFLICT DO NOTHING;
      IF p_event NOT LIKE 'admin:%' THEN keep := collector.no_balls_multiplier(p_player,p_time); END IF;
    END IF;
    FOR pack_number IN 1..granted LOOP
      FOR position_number IN 1..5 LOOP
        -- Exponential race implements weighted sampling with replacement.
        SELECT c.* INTO STRICT picked FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id
          WHERE c.enabled AND (c.set_id=current_set OR s.shared) AND (position_number<>1 OR c.tier<>'T3')
          ORDER BY -ln(1-random()) / (c.weight * CASE WHEN position_number=1 AND c.tier='T2' THEN 4 ELSE 1 END)
          LIMIT 1;
        shiny := random() < CASE picked.tier WHEN 'T3' THEN .10 WHEN 'T2' THEN .08 WHEN 'T1' THEN .05 ELSE .01 END;
        IF shiny AND keep < 1 THEN shiny := random() < keep; END IF;
        INSERT INTO collector.draws VALUES (p_event,pack_number,position_number,picked.uid,shiny);
        INSERT INTO collector.inventory VALUES (p_player,picked.uid,shiny,1)
          ON CONFLICT (player_id,uid,foil) DO UPDATE SET quantity=collector.inventory.quantity+1;
      END LOOP;
    END LOOP;
  END IF;
  RETURN QUERY SELECT d.* FROM collector.draws d WHERE d.event_id=p_event ORDER BY d.pack,d.slot;
END;
$$;

-- Taunts after !boosters: at most one per player per week and one per channel per two hours,
-- reserved before the reply is sent, never twice for the same chat message.
CREATE TABLE IF NOT EXISTS collector.no_balls_taunts (
  event_id text PRIMARY KEY,
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  channel text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX IF NOT EXISTS no_balls_taunts_player ON collector.no_balls_taunts(player_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS no_balls_taunts_channel ON collector.no_balls_taunts(channel, sent_at DESC);

CREATE OR REPLACE FUNCTION collector.reserve_no_balls_taunt(p_event text, p_player text, p_channel text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  status jsonb := collector.no_balls_status(p_player);
BEGIN
  IF p_event IS NULL OR p_player IS NULL OR p_channel IS NULL THEN RETURN NULL; END IF;
  IF NOT (status->>'enabled')::boolean OR NOT (status->>'open')::boolean OR NOT (status->>'started')::boolean
      OR (status->>'level')::integer < collector.setting('no_balls.taunt_level') THEN
    RETURN NULL;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('collector:no-balls-taunt:' || p_channel));
  IF EXISTS (SELECT 1 FROM collector.no_balls_taunts WHERE event_id=p_event)
    OR EXISTS (SELECT 1 FROM collector.no_balls_taunts WHERE player_id=p_player
      AND sent_at > statement_timestamp() - make_interval(days => collector.setting('no_balls.taunt_player_days')::integer))
    OR EXISTS (SELECT 1 FROM collector.no_balls_taunts WHERE channel=p_channel
      AND sent_at > statement_timestamp() - make_interval(secs => collector.setting('no_balls.taunt_channel_hours') * 3600)) THEN
    RETURN NULL;
  END IF;
  INSERT INTO collector.no_balls_taunts(event_id,player_id,channel) VALUES (p_event,p_player,p_channel);
  RETURN status || jsonb_build_object('orbs', (SELECT vaal_orbs FROM collector.players WHERE twitch_id=p_player));
END;
$$;

-- The solo Altar now lowers the gauge in the same transaction as the orb and the card.
CREATE OR REPLACE FUNCTION collector.corrupt_card(p_player text, p_request uuid, p_uid integer, p_foil boolean)
RETURNS collector.corruptions LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  current_set text;
  record collector.corruptions%ROWTYPE;
  coins integer;
  atlas boolean;
  result text;
  replacement integer;
  gauge record;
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

  result := collector.roll_outcome(p_foil, atlas);
  -- Ascendancy passives will change the outcome here, before it touches the inventory.
  SELECT a.applied_outcome, a.result_uid INTO result, replacement
    FROM collector.apply_outcome(p_player, p_uid, p_foil, result, current_set) a;
  UPDATE collector.players SET vaal_orbs=vaal_orbs-1, atlas_influence=atlas_influence AND p_foil WHERE twitch_id=p_player;
  SELECT * INTO gauge FROM collector.no_balls_debit(p_player, statement_timestamp());
  INSERT INTO collector.corruptions(player_id,request_id,set_id,uid,foil,outcome,result_uid,no_balls_before,no_balls_after)
    VALUES(p_player,p_request,current_set,p_uid,p_foil,result,replacement,gauge.before_points,gauge.after_points)
    RETURNING * INTO record;
  RETURN record;
END;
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

REVOKE EXECUTE ON FUNCTION collector.no_balls_debit(text,timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.no_balls_status(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.no_balls_multiplier(text,timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.reserve_no_balls_taunt(text,text,text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION collector.corrupt_card(text,uuid,integer,boolean) FROM PUBLIC;

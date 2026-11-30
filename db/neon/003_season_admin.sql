CREATE TABLE IF NOT EXISTS collector.admin_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  altar_open boolean NOT NULL DEFAULT true,
  chat_boosters boolean,
  chat_vaals boolean,
  chat_events boolean,
  activity_visible boolean NOT NULL DEFAULT true,
  maintenance boolean NOT NULL DEFAULT false
);
INSERT INTO collector.admin_settings(singleton) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS collector.card_descriptors (
  uid integer PRIMARY KEY REFERENCES collector.cards(uid),
  data jsonb NOT NULL CHECK (jsonb_typeof(data)='object')
);
CREATE TABLE IF NOT EXISTS collector.card_art (
  digest text PRIMARY KEY CHECK (digest ~ '^[0-9a-f]{64}$'),
  mime text NOT NULL CHECK (mime IN ('image/png','image/jpeg','image/webp','image/gif')),
  bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 2097152)
);
CREATE SEQUENCE IF NOT EXISTS collector.admin_card_uid AS integer START WITH 2147483647 INCREMENT BY -1 MINVALUE 1 MAXVALUE 2147483647;

CREATE TABLE IF NOT EXISTS collector.admin_audit (
  request_id uuid PRIMARY KEY,
  actor text NOT NULL,
  action text NOT NULL,
  payload jsonb NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE TABLE IF NOT EXISTS collector.admin_event_requests (
  id uuid PRIMARY KEY,
  scenario text NOT NULL,
  target_login text,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','applied','skipped','failed','expired')),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS admin_event_requests_queued ON collector.admin_event_requests(created_at) WHERE status='queued';
CREATE TABLE IF NOT EXISTS collector.admin_bot_status (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  seen_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  connected boolean NOT NULL,
  rehearsal boolean NOT NULL,
  events_available boolean NOT NULL,
  boosters_enabled boolean NOT NULL,
  vaals_enabled boolean NOT NULL
);
CREATE TABLE IF NOT EXISTS collector.admin_quota_bonus (
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  period date NOT NULL,
  boosters integer NOT NULL DEFAULT 0 CHECK (boosters >= 0),
  vaals integer NOT NULL DEFAULT 0 CHECK (vaals >= 0),
  PRIMARY KEY (player_id,period)
);
CREATE TABLE IF NOT EXISTS collector.admin_backups (
  id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  actor text NOT NULL,
  payload jsonb NOT NULL
);

CREATE OR REPLACE FUNCTION collector.remaining_packs(p_player text, at_time timestamptz)
RETURNS integer LANGUAGE sql STABLE AS $$
  SELECT LEAST(10, GREATEST(0, 10
    + COALESCE((SELECT boosters FROM collector.admin_quota_bonus WHERE player_id=p_player AND period=collector.game_day(at_time)),0)
    - COALESCE(sum(packs),0)))::integer FROM collector.openings
    WHERE player_id=p_player AND period=collector.game_day(at_time)
$$;

CREATE OR REPLACE FUNCTION collector.admin_summary() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT jsonb_build_object(
    'setId', (SELECT active_set FROM collector.season WHERE singleton),
    'settings', (SELECT to_jsonb(s) - 'singleton' FROM collector.admin_settings s WHERE singleton),
    'bot', (SELECT to_jsonb(s) - 'singleton' FROM collector.admin_bot_status s WHERE singleton),
    'requests', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY created_at DESC)
      FROM (SELECT * FROM collector.admin_event_requests ORDER BY created_at DESC LIMIT 25) r),'[]'::jsonb),
    'events', COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY applied_at DESC)
      FROM (SELECT id,scenario,source,summary,applied_at FROM collector.chat_events ORDER BY applied_at DESC LIMIT 25) e),'[]'::jsonb),
    'audit', COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY created_at DESC)
      FROM (SELECT request_id,actor,action,result,created_at FROM collector.admin_audit ORDER BY created_at DESC LIMIT 30) a),'[]'::jsonb),
    'backups', COALESCE((SELECT jsonb_agg(to_jsonb(b) ORDER BY created_at DESC)
      FROM (SELECT id,created_at FROM collector.admin_backups ORDER BY created_at DESC LIMIT 20) b),'[]'::jsonb))
$$;

CREATE OR REPLACE FUNCTION collector.admin_backup(p_backup uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT payload FROM collector.admin_backups WHERE id=p_backup
$$;

CREATE OR REPLACE FUNCTION collector.admin_player(p_login text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  WITH matches AS (
    SELECT twitch_id,login,vaal_orbs,
      collector.remaining_packs(twitch_id,statement_timestamp()) AS remaining,
      (SELECT COALESCE(sum(quantity),0)::int FROM collector.inventory WHERE player_id=p.twitch_id)
      + (SELECT COALESCE(sum(quantity),0)::int FROM collector.synthesised_inventory WHERE player_id=p.twitch_id) AS cards
    FROM collector.players p WHERE twitch_id=p_login OR login=lower(p_login)
  )
  SELECT COALESCE(jsonb_agg(to_jsonb(matches)), '[]'::jsonb) FROM matches
$$;

CREATE OR REPLACE FUNCTION collector.admin_apply(
  p_actor text, p_request uuid, p_action text, p_data jsonb,
  p_digest text DEFAULT NULL, p_mime text DEFAULT NULL, p_bytes bytea DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  prior collector.admin_audit%ROWTYPE;
  result jsonb;
  card_row collector.cards%ROWTYPE;
  uid_value integer;
  player text := p_data->>'playerId';
  login_name text;
  day date := collector.game_day(statement_timestamp());
  amount integer;
  backup jsonb;
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' OR p_request IS NULL OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid admin request' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('collector:season-admin'));
  SELECT * INTO prior FROM collector.admin_audit WHERE request_id=p_request;
  IF FOUND THEN
    IF (prior.actor,prior.action,prior.payload) IS DISTINCT FROM (p_actor,p_action,p_data) THEN
      RAISE EXCEPTION 'Conflicting admin request' USING ERRCODE='22023';
    END IF;
    RETURN prior.result;
  END IF;

  CASE p_action
  WHEN 'card' THEN
    IF p_data->>'tier' NOT IN ('T0','T1','T2','T3')
      OR (p_data->>'weight')::numeric NOT BETWEEN .0001 AND 100
      OR jsonb_typeof(p_data->'enabled') IS DISTINCT FROM 'boolean'
      OR jsonb_typeof(p_data->'descriptor') IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Invalid card' USING ERRCODE='22023';
    END IF;
    IF p_digest IS NOT NULL THEN
      INSERT INTO collector.card_art VALUES(p_digest,p_mime,p_bytes) ON CONFLICT DO NOTHING;
    END IF;
    IF p_data->>'uid' IS NULL THEN
      LOOP
        uid_value := nextval('collector.admin_card_uid');
        EXIT WHEN NOT EXISTS (SELECT 1 FROM collector.cards WHERE uid=uid_value);
      END LOOP;
      INSERT INTO collector.cards(uid,slug,set_id,tier,weight,enabled)
        VALUES(uid_value,p_data->>'slug','community',p_data->>'tier',(p_data->>'weight')::numeric,(p_data->>'enabled')::boolean)
        RETURNING * INTO card_row;
    ELSE
      UPDATE collector.cards SET tier=p_data->>'tier', weight=(p_data->>'weight')::numeric, enabled=(p_data->>'enabled')::boolean
        WHERE uid=(p_data->>'uid')::integer RETURNING * INTO card_row;
      IF NOT FOUND THEN RAISE EXCEPTION 'Card not found' USING ERRCODE='22023'; END IF;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id
        WHERE c.enabled AND c.tier<>'T3' AND (s.shared OR s.id=(SELECT active_set FROM collector.season WHERE singleton))) THEN
      RAISE EXCEPTION 'The active booster needs at least one enabled T0–T2 card' USING ERRCODE='22023';
    END IF;
    INSERT INTO collector.card_descriptors(uid,data)
      VALUES(card_row.uid, (p_data->'descriptor') || jsonb_build_object('uid',card_row.uid,'id',card_row.slug,'setId',card_row.set_id))
      ON CONFLICT(uid) DO UPDATE SET data=EXCLUDED.data;
    result := jsonb_build_object('uid',card_row.uid);
  WHEN 'settings' THEN
    UPDATE collector.admin_settings SET
      altar_open=COALESCE((p_data->>'altar_open')::boolean,altar_open),
      activity_visible=COALESCE((p_data->>'activity_visible')::boolean,activity_visible),
      maintenance=COALESCE((p_data->>'maintenance')::boolean,maintenance),
      chat_boosters=CASE WHEN p_data ? 'chat_boosters' THEN (p_data->>'chat_boosters')::boolean ELSE chat_boosters END,
      chat_vaals=CASE WHEN p_data ? 'chat_vaals' THEN (p_data->>'chat_vaals')::boolean ELSE chat_vaals END,
      chat_events=CASE WHEN p_data ? 'chat_events' THEN (p_data->>'chat_events')::boolean ELSE chat_events END
      WHERE singleton;
    result := jsonb_build_object('updated',true);
  WHEN 'event' THEN
    INSERT INTO collector.admin_event_requests(id,scenario,target_login) VALUES(p_request,p_data->>'scenario',p_data->>'target');
    result := jsonb_build_object('status','queued');
  WHEN 'give_boosters', 'give_vaals', 'reset_limits', 'restore_inventory' THEN
    SELECT login INTO login_name FROM collector.players WHERE twitch_id=player FOR NO KEY UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Player not found' USING ERRCODE='22023'; END IF;
    IF p_action='give_boosters' THEN
      SELECT count(*)::int/5 INTO amount FROM collector.open_packs('admin:' || p_request,player,login_name,(p_data->>'amount')::integer);
      result := jsonb_build_object('boosters',amount);
    ELSIF p_action='give_vaals' THEN
      amount := (p_data->>'amount')::integer;
      IF amount NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid Vaal Orb quantity' USING ERRCODE='22023'; END IF;
      UPDATE collector.players SET vaal_orbs=vaal_orbs+amount WHERE twitch_id=player;
      result := jsonb_build_object('vaals',amount);
    ELSIF p_action='reset_limits' THEN
      INSERT INTO collector.admin_quota_bonus(player_id,period,boosters,vaals) VALUES (player,day,
        (SELECT COALESCE(sum(packs),0)::integer FROM collector.openings WHERE player_id=player AND period=day),
        (SELECT COALESCE(sum(batches),0)::integer FROM collector.vaal_claims WHERE player_id=player AND period=day))
      ON CONFLICT(player_id,period) DO UPDATE SET boosters=EXCLUDED.boosters,vaals=EXCLUDED.vaals;
      result := jsonb_build_object('reset',true);
    ELSE
      SELECT payload INTO backup FROM collector.admin_backups WHERE id=(p_data->>'backupId')::uuid;
      IF backup IS NULL OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(backup->'players') p WHERE p->>'twitch_id'=player) THEN
        RAISE EXCEPTION 'Player not found in backup' USING ERRCODE='22023';
      END IF;
      -- Merge by taking the highest recorded quantity. History and newer cards survive.
      INSERT INTO collector.inventory
        SELECT r.player_id,r.uid,r.foil,r.quantity
        FROM jsonb_to_recordset(backup->'inventory') r(player_id text,uid integer,foil boolean,quantity integer)
        WHERE r.player_id=player AND r.quantity>0
        ON CONFLICT (player_id,uid,foil) DO UPDATE SET quantity=GREATEST(collector.inventory.quantity,EXCLUDED.quantity);
      INSERT INTO collector.synthesised_inventory
        SELECT r.player_id,r.uid,r.quantity
        FROM jsonb_to_recordset(backup->'synthesised') r(player_id text,uid integer,quantity integer)
        WHERE r.player_id=player
        ON CONFLICT (player_id,uid) DO UPDATE SET quantity=GREATEST(collector.synthesised_inventory.quantity,EXCLUDED.quantity);
      result := jsonb_build_object('restored',true);
    END IF;
  WHEN 'backup' THEN
    INSERT INTO collector.admin_backups(id,actor,payload)
      SELECT p_request,p_actor,jsonb_build_object(
        'set', (SELECT active_set FROM collector.season WHERE singleton),
        'players', COALESCE((SELECT jsonb_agg(jsonb_build_object('twitch_id',p.twitch_id,'login',p.login)) FROM collector.players p),'[]'::jsonb),
        'inventory', COALESCE((SELECT jsonb_agg(to_jsonb(i)) FROM collector.inventory i WHERE quantity>0),'[]'::jsonb),
        'synthesised', COALESCE((SELECT jsonb_agg(to_jsonb(i)) FROM collector.synthesised_inventory i),'[]'::jsonb),
        'rules', COALESCE((SELECT jsonb_agg(to_jsonb(c) || jsonb_build_object('descriptor',d.data))
          FROM collector.cards c LEFT JOIN collector.card_descriptors d USING(uid)),'[]'::jsonb));
    result := jsonb_build_object('backupId',p_request);
  ELSE
    RAISE EXCEPTION 'Unknown admin action' USING ERRCODE='22023';
  END CASE;
  INSERT INTO collector.admin_audit(request_id,actor,action,payload,result) VALUES(p_request,p_actor,p_action,p_data,result);
  RETURN result;
END
$$;
REVOKE ALL ON FUNCTION collector.admin_apply(text,uuid,text,jsonb,text,text,bytea) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_backup(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_player(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_summary() FROM PUBLIC;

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
    SELECT LEAST(p_requested, GREATEST(0, 5 + COALESCE((SELECT vaals FROM collector.admin_quota_bonus WHERE player_id=p_player AND period=today),0)-COALESCE(sum(c.batches),0))) INTO granted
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

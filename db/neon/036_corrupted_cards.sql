-- The corrupted rarity (.suivre/tasks/task-040-ajouter-la-rarete-corrompue.md).
--
-- A normal card the Altar leaves as it is too many times in a row ends corrupted: three « rien » in a
-- row, two for a Vaal Priest (corruption.streak, corruption.priest_streak). The corrupted copy leaves
-- the inventory for a table of its own, as a synthesised card does, which keeps it out of reach of the
-- Altar, the Temple, the Marché and the chat's events, for good.
--
-- Additive: the site and the bot of today keep working once it is applied. collector.corrupt_card
-- still answers outcome 'nothing' for the Vaal that corrupts, and says it in a new column, corrupted.

CREATE TABLE IF NOT EXISTS collector.corrupted_inventory (
  player_id text NOT NULL REFERENCES collector.players(twitch_id) ON DELETE CASCADE,
  uid integer NOT NULL REFERENCES collector.cards(uid),
  quantity integer NOT NULL CHECK (quantity > 0),
  first_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (player_id, uid)
);

-- The current series of « rien » of a player's normal copies of a card, at the Altar.
CREATE TABLE IF NOT EXISTS collector.vaal_streaks (
  player_id text NOT NULL REFERENCES collector.players(twitch_id) ON DELETE CASCADE,
  uid integer NOT NULL REFERENCES collector.cards(uid),
  nothings smallint NOT NULL CHECK (nothings > 0),
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (player_id, uid)
);

-- What a Vaal did to the series: corrupted the card, or brought its series to `streak` « rien ».
ALTER TABLE collector.corruptions ADD COLUMN IF NOT EXISTS corrupted boolean NOT NULL DEFAULT false;
ALTER TABLE collector.corruptions ADD COLUMN IF NOT EXISTS streak smallint;

-- A stack that empties (its last copy sold, given, sacrificed, destroyed) forgets its series: a card
-- that comes back later starts again.
CREATE OR REPLACE FUNCTION collector.forget_vaal_streak() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  IF NOT OLD.foil THEN
    DELETE FROM collector.vaal_streaks WHERE player_id=OLD.player_id AND uid=OLD.uid;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION collector.forget_vaal_streak() FROM PUBLIC;
DROP TRIGGER IF EXISTS inventory_forgets_vaal_streak ON collector.inventory;
CREATE TRIGGER inventory_forgets_vaal_streak AFTER DELETE ON collector.inventory
  FOR EACH ROW EXECUTE FUNCTION collector.forget_vaal_streak();

INSERT INTO collector.game_settings AS s (key,section,position,label,help,unit,total_group,value,default_value,minimum,maximum)
SELECT key,section,position,label,help,unit,total_group,default_value,default_value,minimum,maximum FROM (VALUES
  ('corruption.streak','altar',40,'Série avant corruption','« Rien » d''affilée sur une même carte normale qui la corrompent.','count',NULL,3,1,10),
  ('corruption.priest_streak','altar',41,'Série avant corruption · Vaal Priest','La même série, pour un joueur Vaal Priest.','count',NULL,2,1,10)
) AS seed(key,section,position,label,help,unit,total_group,default_value,minimum,maximum)
ON CONFLICT (key) DO UPDATE SET section=EXCLUDED.section, position=EXCLUDED.position, label=EXCLUDED.label,
  help=EXCLUDED.help, unit=EXCLUDED.unit, total_group=EXCLUDED.total_group, default_value=EXCLUDED.default_value,
  minimum=EXCLUDED.minimum, maximum=EXCLUDED.maximum,
  value=LEAST(GREATEST(s.value,EXCLUDED.minimum),EXCLUDED.maximum);

-- The solo Altar, with the series (the same function as in 015_gambler_explorer.sql otherwise).
CREATE OR REPLACE FUNCTION collector.corrupt_card(p_player text, p_request uuid, p_uid integer, p_foil boolean)
RETURNS collector.corruptions LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  current_set text;
  record collector.corruptions%ROWTYPE;
  coins integer;
  atlas boolean;
  result text;
  rolled text;
  blocked text;
  replacement integer;
  gauge record;
  reprieve uuid;
  ward uuid;
  series smallint;
  corrupted boolean := false;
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

  rolled := collector.roll_outcome(p_foil, atlas);
  result := rolled;
  IF rolled='destroyed' THEN
    SELECT id INTO ward FROM collector.card_wards WHERE player_id=p_player AND uid=p_uid AND foil=p_foil AND consumed_at IS NULL;
    IF ward IS NOT NULL THEN
      UPDATE collector.card_wards SET consumed_at=statement_timestamp(), consumed_by='altar:' || p_request WHERE id=ward;
      blocked := rolled;
      result := 'nothing';
    END IF;
  END IF;
  IF blocked IS NULL AND rolled IN ('destroyed','lose_foil') AND collector.karui_absorb(p_player, 'altar:' || p_request) IS NOT NULL THEN
    blocked := rolled;
    result := 'nothing';
  END IF;
  SELECT a.applied_outcome, a.result_uid INTO result, replacement
    FROM collector.apply_outcome(p_player, p_uid, p_foil, result, current_set) a;
  -- The series of « rien » of this card (task-040). Only a normal card can be left as it is (a foil
  -- one never rolls « rien »). A true « rien » lengthens it, and the last one it allows corrupts the
  -- card: one copy leaves the inventory for collector.corrupted_inventory, for good. A real outcome
  -- ends the series; an outcome a ward or a shield turned into « rien » leaves it as it was.
  IF NOT p_foil THEN
    IF rolled='nothing' AND blocked IS NULL AND result='nothing' THEN
      INSERT INTO collector.vaal_streaks(player_id,uid,nothings) VALUES (p_player,p_uid,1)
        ON CONFLICT (player_id,uid) DO UPDATE SET nothings=collector.vaal_streaks.nothings+1, updated_at=statement_timestamp()
        RETURNING nothings INTO series;
      IF series >= collector.setting(CASE WHEN collector.current_ascendancy(p_player)='vaal_priest'
          THEN 'corruption.priest_streak' ELSE 'corruption.streak' END) THEN
        UPDATE collector.inventory SET quantity=quantity-1 WHERE player_id=p_player AND uid=p_uid AND NOT foil;
        DELETE FROM collector.inventory WHERE player_id=p_player AND uid=p_uid AND NOT foil AND quantity=0;
        INSERT INTO collector.corrupted_inventory(player_id,uid,quantity) VALUES (p_player,p_uid,1)
          ON CONFLICT (player_id,uid) DO UPDATE SET quantity=collector.corrupted_inventory.quantity+1;
        DELETE FROM collector.vaal_streaks WHERE player_id=p_player AND uid=p_uid;
        corrupted := true;
      END IF;
    ELSIF blocked IS NULL THEN
      DELETE FROM collector.vaal_streaks WHERE player_id=p_player AND uid=p_uid;
    END IF;
  END IF;
  IF result='destroyed' AND collector.current_ascendancy(p_player)='vaal_priest' THEN
    INSERT INTO collector.priest_reprieves(player_id,set_id,uid,foil,corruption_request,expires_at)
      VALUES (p_player,current_set,p_uid,p_foil,p_request,
        statement_timestamp() + make_interval(mins => collector.setting('priest.reprieve_minutes')::integer))
      RETURNING id INTO reprieve;
  END IF;
  UPDATE collector.players SET vaal_orbs=vaal_orbs-1, atlas_influence=atlas_influence AND p_foil WHERE twitch_id=p_player;
  SELECT * INTO gauge FROM collector.no_balls_debit(p_player, statement_timestamp());
  INSERT INTO collector.corruptions(player_id,request_id,set_id,uid,foil,outcome,result_uid,no_balls_before,no_balls_after,blocked_outcome,reprieve_id,ward_id,corrupted,streak)
    VALUES(p_player,p_request,current_set,p_uid,p_foil,result,replacement,gauge.before_points,gauge.after_points,blocked,reprieve,ward,corrupted,series)
    RETURNING * INTO record;
  RETURN record;
END;
$$;

-- The Registre counts a corrupted card like any card owned.
CREATE OR REPLACE FUNCTION collector.registry_percent(p_player text)
RETURNS numeric LANGUAGE sql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
  WITH registry AS (
    SELECT c.uid FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id
    JOIN collector.season a ON a.singleton AND (c.set_id=a.active_set OR s.shared)
  ), owned AS (
    SELECT uid FROM collector.owned_cards WHERE player_id=p_player
    UNION SELECT uid FROM collector.synthesised_inventory WHERE player_id=p_player
    UNION SELECT uid FROM collector.corrupted_inventory WHERE player_id=p_player
  )
  SELECT CASE WHEN count(*)=0 THEN 0 ELSE round(100.0 * count(*) FILTER (WHERE r.uid IN (SELECT uid FROM owned)) / count(*), 1) END
  FROM registry r
$$;

-- The admin's search of a player counts the corrupted cards with the others.
CREATE OR REPLACE FUNCTION collector.admin_player(p_login text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  WITH matches AS (
    SELECT twitch_id,login,vaal_orbs,
      collector.remaining_packs(twitch_id,statement_timestamp()) AS remaining,
      (SELECT COALESCE(sum(quantity),0)::int FROM collector.owned_cards WHERE player_id=p.twitch_id)
      + (SELECT COALESCE(sum(quantity),0)::int FROM collector.synthesised_inventory WHERE player_id=p.twitch_id)
      + (SELECT COALESCE(sum(quantity),0)::int FROM collector.corrupted_inventory WHERE player_id=p.twitch_id) AS cards
    FROM collector.players p WHERE twitch_id=p_login OR login=lower(p_login)
  )
  SELECT COALESCE(jsonb_agg(to_jsonb(matches)), '[]'::jsonb) FROM matches
$$;

-- The admin's backups keep the corrupted cards, and a restore brings them back (the same function as
-- in 003_season_admin.sql otherwise).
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
      -- The corrupted cards (task-040), in the backups taken since
      INSERT INTO collector.corrupted_inventory(player_id,uid,quantity)
        SELECT r.player_id,r.uid,r.quantity
        FROM jsonb_to_recordset(COALESCE(backup->'corrupted','[]'::jsonb)) r(player_id text,uid integer,quantity integer)
        WHERE r.player_id=player AND r.quantity>0
        ON CONFLICT (player_id,uid) DO UPDATE SET quantity=GREATEST(collector.corrupted_inventory.quantity,EXCLUDED.quantity);
      result := jsonb_build_object('restored',true);
    END IF;
  WHEN 'backup' THEN
    INSERT INTO collector.admin_backups(id,actor,payload)
      SELECT p_request,p_actor,jsonb_build_object(
        'set', (SELECT active_set FROM collector.season WHERE singleton),
        'players', COALESCE((SELECT jsonb_agg(jsonb_build_object('twitch_id',p.twitch_id,'login',p.login)) FROM collector.players p),'[]'::jsonb),
        'inventory', COALESCE((SELECT jsonb_agg(to_jsonb(i)) FROM collector.inventory i WHERE quantity>0),'[]'::jsonb),
        'synthesised', COALESCE((SELECT jsonb_agg(to_jsonb(i)) FROM collector.synthesised_inventory i),'[]'::jsonb),
        'corrupted', COALESCE((SELECT jsonb_agg(jsonb_build_object('player_id',i.player_id,'uid',i.uid,'quantity',i.quantity)) FROM collector.corrupted_inventory i),'[]'::jsonb),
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

-- The Market: an author who has a card corrupted has that card, like a synthesised one (the same
-- functions as in 014_trades.sql otherwise). A trade never brings them a second copy of it.
CREATE OR REPLACE FUNCTION collector.trade_offer_accept(p_player text, p_request uuid, p_offer uuid, p_uid integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  offer collector.trade_offers%ROWTYPE;
  needed numeric := collector.setting('trades.registry_percent');
  limit_per_day numeric := collector.setting('trades.daily_limit');
BEGIN
  IF p_player IS NULL OR p_request IS NULL OR p_offer IS NULL OR p_uid IS NULL THEN
    RAISE EXCEPTION 'Invalid trade' USING ERRCODE='22023';
  END IF;
  PERFORM collector.expire_trade_offers();
  SELECT * INTO offer FROM collector.trade_offers WHERE id=p_offer;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown offer' USING ERRCODE='P0002'; END IF;
  PERFORM 1 FROM collector.players WHERE twitch_id IN (p_player, offer.player_id) ORDER BY twitch_id FOR NO KEY UPDATE;
  SELECT * INTO offer FROM collector.trade_offers WHERE id=p_offer FOR UPDATE;
  IF offer.accept_request = p_request THEN
    IF offer.partner_id <> p_player OR offer.partner_uid <> p_uid THEN
      RAISE EXCEPTION 'Conflicting trade request' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('offer', offer.id, 'received', offer.uid, 'given', offer.partner_uid);
  END IF;
  IF offer.status <> 'open' OR offer.expires_at <= statement_timestamp() THEN
    RAISE EXCEPTION 'The offer is no longer open' USING ERRCODE='P0001';
  END IF;
  IF offer.player_id = p_player THEN RAISE EXCEPTION 'You cannot accept your own offer' USING ERRCODE='P0001'; END IF;
  IF collector.registry_percent(p_player) < needed THEN RAISE EXCEPTION 'Not enough of the registry' USING ERRCODE='P0001'; END IF;
  IF collector.trades_today(p_player) >= limit_per_day THEN RAISE EXCEPTION 'Daily trade limit reached' USING ERRCODE='P0001'; END IF;
  IF collector.trades_today(offer.player_id) >= limit_per_day THEN RAISE EXCEPTION 'The author reached the daily trade limit' USING ERRCODE='P0001'; END IF;
  IF p_uid = offer.uid OR NOT EXISTS (SELECT 1 FROM collector.normal_duplicates(p_player) d WHERE d.uid=p_uid AND d.tier=offer.tier) THEN
    RAISE EXCEPTION 'This card does not fit the offer' USING ERRCODE='P0002';
  END IF;
  IF EXISTS (SELECT 1 FROM collector.owned_cards WHERE player_id=offer.player_id AND uid=p_uid)
    OR EXISTS (SELECT 1 FROM collector.synthesised_inventory WHERE player_id=offer.player_id AND uid=p_uid)
    OR EXISTS (SELECT 1 FROM collector.corrupted_inventory WHERE player_id=offer.player_id AND uid=p_uid) THEN
    RAISE EXCEPTION 'The author already has this card' USING ERRCODE='P0002';
  END IF;

  -- The offered card leaves the escrow for the player; the player's duplicate goes to the author.
  DELETE FROM collector.escrow WHERE id=offer.escrow_id;
  INSERT INTO collector.inventory(player_id,uid,foil,quantity) VALUES (p_player,offer.uid,false,1)
    ON CONFLICT (player_id,uid,foil) DO UPDATE SET quantity=collector.inventory.quantity+1;
  UPDATE collector.inventory SET quantity=quantity-1 WHERE player_id=p_player AND uid=p_uid AND NOT foil;
  INSERT INTO collector.inventory(player_id,uid,foil,quantity) VALUES (offer.player_id,p_uid,false,1)
    ON CONFLICT (player_id,uid,foil) DO UPDATE SET quantity=collector.inventory.quantity+1;
  UPDATE collector.trade_offers SET status='accepted', closed_at=statement_timestamp(), escrow_id=NULL,
    partner_id=p_player, partner_uid=p_uid, accept_request=p_request, accepted_day=collector.game_day(statement_timestamp())
    WHERE id=p_offer;
  RETURN jsonb_build_object('offer', offer.id, 'received', offer.uid, 'given', p_uid);
END;
$$;

CREATE OR REPLACE FUNCTION collector.trade_market(p_player text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  PERFORM collector.expire_trade_offers();
  RETURN jsonb_build_object(
    'registry', collector.registry_percent(p_player),
    'registryNeeded', collector.setting('trades.registry_percent'),
    'tradesToday', collector.trades_today(p_player),
    'dailyLimit', collector.setting('trades.daily_limit'),
    'maxOpenOffers', collector.setting('trades.max_open_offers'),
    'offers', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', o.id, 'login', p.login, 'uid', o.uid, 'tier', o.tier, 'createdAt', o.created_at, 'expiresAt', o.expires_at,
        'matches', COALESCE((SELECT jsonb_agg(d.uid ORDER BY d.uid) FROM collector.normal_duplicates(p_player) d
          WHERE d.tier=o.tier AND d.uid<>o.uid
            AND NOT EXISTS (SELECT 1 FROM collector.owned_cards w WHERE w.player_id=o.player_id AND w.uid=d.uid)
            AND NOT EXISTS (SELECT 1 FROM collector.synthesised_inventory w WHERE w.player_id=o.player_id AND w.uid=d.uid)
            AND NOT EXISTS (SELECT 1 FROM collector.corrupted_inventory w WHERE w.player_id=o.player_id AND w.uid=d.uid)), '[]'::jsonb))
        ORDER BY o.created_at DESC)
      FROM collector.trade_offers o JOIN collector.players p ON p.twitch_id=o.player_id
      WHERE o.status='open' AND o.player_id<>p_player), '[]'::jsonb),
    'mine', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id', o.id, 'uid', o.uid, 'tier', o.tier, 'status', o.status, 'createdAt', o.created_at, 'expiresAt', o.expires_at,
        'partner', pp.login, 'partnerUid', o.partner_uid, 'closedAt', o.closed_at) ORDER BY o.created_at DESC)
      FROM collector.trade_offers o LEFT JOIN collector.players pp ON pp.twitch_id=o.partner_id
      WHERE o.player_id=p_player AND o.created_at > statement_timestamp() - interval '30 days'), '[]'::jsonb),
    'duplicates', COALESCE((SELECT jsonb_agg(jsonb_build_object('uid', d.uid, 'tier', d.tier, 'quantity', d.quantity) ORDER BY d.tier, d.uid)
      FROM collector.normal_duplicates(p_player) d), '[]'::jsonb));
END;
$$;

REVOKE ALL ON FUNCTION collector.trade_offer_accept(text,uuid,uuid,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.trade_market(text) FROM PUBLIC;

-- The admin's sheet of a player: each of the last Vaals says whether it corrupted the card (the same
-- function as in 023_admin_player_sheet.sql otherwise; its outcome stays 'nothing').
CREATE OR REPLACE FUNCTION collector.admin_player_sheet(p_player text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  current_set text := (SELECT active_set FROM collector.season WHERE singleton);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM collector.players WHERE twitch_id=p_player) THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'ascendancy', collector.ascendancy_state(p_player),
    'held', collector.priest_hold(p_player),
    'noBalls', collector.no_balls_status(p_player),
    'runes', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'enabled', r.enabled, 'quantity', COALESCE(i.quantity, 0)) ORDER BY r.position)
      FROM collector.explorer_runes r LEFT JOIN collector.rune_inventory i ON i.rune_id=r.id AND i.player_id=p_player
      WHERE r.enabled OR i.quantity > 0), '[]'),
    'wards', COALESCE((SELECT jsonb_agg(jsonb_build_object('uid', uid, 'foil', foil, 'createdAt', created_at) ORDER BY created_at)
      FROM collector.card_wards WHERE player_id=p_player AND consumed_at IS NULL), '[]'),
    'offers', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'uid', uid, 'tier', tier, 'createdAt', created_at, 'expiresAt', expires_at) ORDER BY created_at DESC)
      FROM collector.trade_offers WHERE player_id=p_player AND status='open'), '[]'),
    'trades', (SELECT count(*)::int FROM collector.trade_offers WHERE status='accepted' AND (player_id=p_player OR partner_id=p_player)),
    'escrow', COALESCE((SELECT jsonb_agg(jsonb_build_object('kind', holder_kind, 'uid', uid, 'foil', foil) ORDER BY created_at)
      FROM collector.escrow WHERE player_id=p_player), '[]'),
    'corruptions', COALESCE((SELECT jsonb_agg(jsonb_build_object('uid', uid, 'foil', foil, 'outcome', outcome, 'resultUid', result_uid,
        'source', source, 'blocked', blocked_outcome, 'corrupted', corrupted, 'createdAt', created_at) ORDER BY created_at DESC)
      FROM (SELECT * FROM collector.corruptions WHERE player_id=p_player AND set_id=current_set ORDER BY created_at DESC LIMIT 8) c), '[]'));
END;
$$;

REVOKE ALL ON FUNCTION collector.admin_player_sheet(text) FROM PUBLIC;

-- Ascendancies: one active passive per player and season, unlocked by 20 % of the registry and a
-- feat of its own, changed for a price. Karui Guardian (a shield) and Vaal Priest (a reprieve)
-- act inside the corruption itself, so no path bypasses them. Spec: docs/ASCENDANCES.md.

INSERT INTO collector.game_settings AS s (key,section,position,label,help,unit,total_group,value,default_value,minimum,maximum)
SELECT key,'ascendancies',position,label,help,unit,NULL,default_value,default_value,minimum,maximum FROM (VALUES
  ('ascendancy.registry_percent',10,'Registre requis','Part du registre du set actif à posséder pour voir la page des ascendances.','percent',20,0,100),
  ('ascendancy.change_cost',11,'Prix d’un changement','Orbes pour passer à une autre ascendance débloquée. Le premier choix est gratuit.','orbs',50,0,500),
  ('ascendancy.feat_priest',20,'Exploit Vaal Priest · corruptions','Corruptions réelles (Autel, ou streamer du Temple) pendant la saison.','count',50,1,1000),
  ('ascendancy.feat_gambler',21,'Exploit Perandus Gambler · foils posées','Foils vaalées à l’Autel, quel que soit le résultat.','count',5,1,100),
  ('ascendancy.feat_karui',22,'Exploit Karui Guardian · jauge atteinte','Points de No Balls atteints au moins une fois.','points',50,1,100),
  ('ascendancy.feat_explorer',23,'Exploit Kalguuran Explorer · partenaires','Échanges conclus avec autant de joueurs différents.','count',3,1,20),
  ('karui.shield_cost',30,'Prix du bouclier','Orbes pour activer un bouclier. Un seul actif à la fois, sans expiration.','orbs',10,0,100),
  ('priest.daily_bonus',40,'Orbes en plus par jour','Ajoutées à la première réclamation d’orbes du jour.','orbs',5,0,50),
  ('priest.reprieve_minutes',41,'Durée du sursis','Temps pour racheter une carte détruite.','minutes',10,1,1440),
  ('priest.redeem_cost',42,'Prix du rachat','Orbes pour sauver la carte, en plus de l’orbe de la nouvelle Vaal.','orbs',5,0,100)
) AS seed(key,position,label,help,unit,default_value,minimum,maximum)
ON CONFLICT (key) DO UPDATE SET section=EXCLUDED.section, position=EXCLUDED.position, label=EXCLUDED.label,
  help=EXCLUDED.help, unit=EXCLUDED.unit, default_value=EXCLUDED.default_value,
  minimum=EXCLUDED.minimum, maximum=EXCLUDED.maximum,
  value=LEAST(GREATEST(s.value,EXCLUDED.minimum),EXCLUDED.maximum);

CREATE TABLE IF NOT EXISTS collector.player_ascendancies (
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  set_id text NOT NULL REFERENCES collector.sets(id),
  ascendancy text NOT NULL CHECK (ascendancy IN ('vaal_priest','perandus_gambler','kalguuran_explorer','karui_guardian')),
  chosen_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (player_id, set_id)
);
-- Every choice and change, with its price: the request id makes a retry harmless.
CREATE TABLE IF NOT EXISTS collector.ascendancy_history (
  request_id uuid PRIMARY KEY,
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  set_id text NOT NULL REFERENCES collector.sets(id),
  previous text,
  ascendancy text NOT NULL,
  cost integer NOT NULL,
  actor text,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
-- An unlock stays acquired, even if the admin raises a threshold later.
CREATE TABLE IF NOT EXISTS collector.ascendancy_unlocks (
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  set_id text NOT NULL REFERENCES collector.sets(id),
  ascendancy text NOT NULL,
  unlocked_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (player_id, set_id, ascendancy)
);

CREATE TABLE IF NOT EXISTS collector.karui_shields (
  request_id uuid PRIMARY KEY,
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  set_id text NOT NULL REFERENCES collector.sets(id),
  bought_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  consumed_at timestamptz,
  consumed_by text
);
CREATE UNIQUE INDEX IF NOT EXISTS karui_one_shield ON collector.karui_shields(player_id) WHERE consumed_at IS NULL;

-- A destroyed card of a Vaal Priest waits here: the card has left the inventory, it can be bought back.
CREATE TABLE IF NOT EXISTS collector.priest_reprieves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  set_id text NOT NULL REFERENCES collector.sets(id),
  uid integer NOT NULL REFERENCES collector.cards(uid),
  foil boolean NOT NULL,
  corruption_request uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  redeemed_by uuid UNIQUE,
  redeemed_at timestamptz
);
CREATE INDEX IF NOT EXISTS priest_reprieves_player ON collector.priest_reprieves(player_id, expires_at DESC);

ALTER TABLE collector.corruptions ADD COLUMN IF NOT EXISTS blocked_outcome text;
ALTER TABLE collector.corruptions ADD COLUMN IF NOT EXISTS reprieve_id uuid;

-- Lines of the ancestors when a shield holds. Editable later from the admin.
CREATE TABLE IF NOT EXISTS collector.ascendancy_lines (
  kind text NOT NULL CHECK (kind ~ '^[a-z_]{1,40}$'),
  line text NOT NULL CHECK (length(line) BETWEEN 1 AND 260),
  PRIMARY KEY (kind, line)
);
INSERT INTO collector.ascendancy_lines(kind,line) VALUES
  ('karui_shield','Les ancêtres Karui ont dit non. La carte de @{username} ne tombera pas aujourd’hui.'),
  ('karui_shield','La volonté de Tukohama empêche sa destruction. @{username} garde sa carte.'),
  ('karui_shield','Hinekora refuse cette carte : son heure n’est pas venue. @{username} est épargné.'),
  ('karui_shield','Le bouclier de Kaom se lève devant @{username}. Rien ne passe.'),
  ('karui_shield','Valako gronde, et l’orage dévie de @{username}.'),
  ('karui_shield','Ngamahu garde la flamme : la carte de @{username} ne brûlera pas.')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION collector.current_ascendancy(p_player text)
RETURNS text LANGUAGE sql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT a.ascendancy FROM collector.player_ascendancies a JOIN collector.season s ON s.singleton AND s.active_set=a.set_id
  WHERE a.player_id=p_player
$$;

-- Distinct cards owned (any finish, set aside included) among the cards of the active set.
CREATE OR REPLACE FUNCTION collector.registry_percent(p_player text)
RETURNS numeric LANGUAGE sql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
  WITH registry AS (
    SELECT c.uid FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id
    JOIN collector.season a ON a.singleton AND (c.set_id=a.active_set OR s.shared)
  ), owned AS (
    SELECT uid FROM collector.owned_cards WHERE player_id=p_player
    UNION SELECT uid FROM collector.synthesised_inventory WHERE player_id=p_player
  )
  SELECT CASE WHEN count(*)=0 THEN 0 ELSE round(100.0 * count(*) FILTER (WHERE r.uid IN (SELECT uid FROM owned)) / count(*), 1) END
  FROM registry r
$$;

-- Distinct trade partners of the season (the marketplace fills this in later).
CREATE OR REPLACE FUNCTION collector.trade_partners(p_player text)
RETURNS integer LANGUAGE plpgsql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  RETURN 0;
END;
$$;

-- Where each feat stands, recording the unlocks reached. The caller decides when to write.
CREATE OR REPLACE FUNCTION collector.ascendancy_state(p_player text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  current_set text := (SELECT active_set FROM collector.season WHERE singleton);
  registry numeric := collector.registry_percent(p_player);
  registry_needed numeric := collector.setting('ascendancy.registry_percent');
  corruptions integer;
  foils integer;
  feats jsonb;
  entry record;
  list jsonb := '[]';
  shield collector.karui_shields%ROWTYPE;
  reprieve collector.priest_reprieves%ROWTYPE;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE foil) INTO corruptions, foils FROM collector.corruptions
    WHERE player_id=p_player AND set_id=current_set AND source IN ('altar','temple_host');
  feats := jsonb_build_object(
    'vaal_priest', jsonb_build_object('value', corruptions, 'target', collector.setting('ascendancy.feat_priest')),
    'perandus_gambler', jsonb_build_object('value', foils, 'target', collector.setting('ascendancy.feat_gambler')),
    'karui_guardian', jsonb_build_object('value', floor((collector.no_balls_status(p_player)->>'peak')::numeric), 'target', collector.setting('ascendancy.feat_karui')),
    'kalguuran_explorer', jsonb_build_object('value', collector.trade_partners(p_player), 'target', collector.setting('ascendancy.feat_explorer')));
  IF registry >= registry_needed AND EXISTS (SELECT 1 FROM collector.players WHERE twitch_id=p_player) THEN
    INSERT INTO collector.ascendancy_unlocks(player_id,set_id,ascendancy)
      SELECT p_player, current_set, key FROM jsonb_each(feats)
      WHERE (value->>'value')::numeric >= (value->>'target')::numeric
      ON CONFLICT DO NOTHING;
  END IF;
  FOR entry IN SELECT key, value FROM jsonb_each(feats) ORDER BY key LOOP
    list := list || jsonb_build_object('id', entry.key, 'feat', entry.value,
      'unlockedAt', (SELECT unlocked_at FROM collector.ascendancy_unlocks
        WHERE player_id=p_player AND set_id=current_set AND ascendancy=entry.key));
  END LOOP;
  SELECT * INTO shield FROM collector.karui_shields WHERE player_id=p_player AND consumed_at IS NULL;
  SELECT * INTO reprieve FROM collector.priest_reprieves WHERE player_id=p_player AND redeemed_at IS NULL
    AND expires_at > statement_timestamp() ORDER BY expires_at DESC LIMIT 1;
  RETURN jsonb_build_object(
    'registry', registry, 'registryNeeded', registry_needed, 'visible', registry >= registry_needed,
    'current', collector.current_ascendancy(p_player),
    'changeCost', collector.setting('ascendancy.change_cost'),
    'ascendancies', list,
    'shield', CASE WHEN shield.request_id IS NULL THEN NULL ELSE jsonb_build_object('boughtAt', shield.bought_at) END,
    'shieldCost', collector.setting('karui.shield_cost'),
    'reprieve', CASE WHEN reprieve.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', reprieve.id, 'uid', reprieve.uid, 'foil', reprieve.foil, 'expiresAt', reprieve.expires_at,
      'cost', collector.setting('priest.redeem_cost') + 1) END,
    'orbs', (SELECT vaal_orbs FROM collector.players WHERE twitch_id=p_player));
END;
$$;

-- Chooses an unlocked ascendancy: the first choice is free, a change costs orbs.
CREATE OR REPLACE FUNCTION collector.choose_ascendancy(p_player text, p_request uuid, p_ascendancy text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  current_set text;
  previous text;
  price integer := 0;
  coins integer;
  done collector.ascendancy_history%ROWTYPE;
BEGIN
  IF p_player IS NULL OR p_request IS NULL
    OR p_ascendancy NOT IN ('vaal_priest','perandus_gambler','kalguuran_explorer','karui_guardian') THEN
    RAISE EXCEPTION 'Invalid ascendancy' USING ERRCODE='22023';
  END IF;
  SELECT vaal_orbs INTO coins FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ascendancy locked' USING ERRCODE='P0002'; END IF;
  SELECT * INTO done FROM collector.ascendancy_history WHERE request_id=p_request;
  IF FOUND THEN
    IF (done.player_id, done.ascendancy) IS DISTINCT FROM (p_player, p_ascendancy) THEN
      RAISE EXCEPTION 'Conflicting ascendancy request' USING ERRCODE='22023';
    END IF;
    RETURN collector.ascendancy_state(p_player);
  END IF;
  SELECT active_set INTO STRICT current_set FROM collector.season WHERE singleton;
  PERFORM collector.ascendancy_state(p_player);
  IF NOT EXISTS (SELECT 1 FROM collector.ascendancy_unlocks
      WHERE player_id=p_player AND set_id=current_set AND ascendancy=p_ascendancy) THEN
    RAISE EXCEPTION 'Ascendancy locked' USING ERRCODE='P0002';
  END IF;
  previous := collector.current_ascendancy(p_player);
  IF previous = p_ascendancy THEN RETURN collector.ascendancy_state(p_player); END IF;
  IF previous IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM collector.priest_reprieves WHERE player_id=p_player AND redeemed_at IS NULL
        AND expires_at > statement_timestamp()) THEN
      RAISE EXCEPTION 'A card is in reprieve' USING ERRCODE='P0001';
    END IF;
    price := collector.setting('ascendancy.change_cost');
    IF coins < price THEN RAISE EXCEPTION 'Not enough Vaal Orbs' USING ERRCODE='P0001'; END IF;
    UPDATE collector.players SET vaal_orbs=vaal_orbs-price WHERE twitch_id=p_player;
    -- Leaving the Karui: the active shield is lost, without refund.
    UPDATE collector.karui_shields SET consumed_at=statement_timestamp(), consumed_by='change'
      WHERE player_id=p_player AND consumed_at IS NULL;
  END IF;
  INSERT INTO collector.player_ascendancies(player_id,set_id,ascendancy) VALUES (p_player,current_set,p_ascendancy)
    ON CONFLICT (player_id,set_id) DO UPDATE SET ascendancy=EXCLUDED.ascendancy, chosen_at=EXCLUDED.chosen_at;
  INSERT INTO collector.ascendancy_history(request_id,player_id,set_id,previous,ascendancy,cost)
    VALUES (p_request,p_player,current_set,previous,p_ascendancy,price);
  RETURN collector.ascendancy_state(p_player);
END;
$$;

-- For tests and support: gives (or removes, with NULL) an ascendancy without feat nor price.
CREATE OR REPLACE FUNCTION collector.admin_set_ascendancy(p_actor text, p_request uuid, p_player text, p_ascendancy text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  current_set text := (SELECT active_set FROM collector.season WHERE singleton);
  body jsonb := jsonb_build_object('player', p_player, 'ascendancy', p_ascendancy);
  prior collector.admin_audit%ROWTYPE;
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' OR p_request IS NULL OR p_player IS NULL
    OR (p_ascendancy IS NOT NULL AND p_ascendancy NOT IN ('vaal_priest','perandus_gambler','kalguuran_explorer','karui_guardian')) THEN
    RAISE EXCEPTION 'Invalid ascendancy' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('collector:season-admin'));
  SELECT * INTO prior FROM collector.admin_audit WHERE request_id=p_request;
  IF FOUND THEN RETURN prior.result; END IF;
  PERFORM 1 FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Player not found' USING ERRCODE='22023'; END IF;
  IF p_ascendancy IS NULL THEN
    DELETE FROM collector.player_ascendancies WHERE player_id=p_player AND set_id=current_set;
  ELSE
    INSERT INTO collector.ascendancy_unlocks(player_id,set_id,ascendancy) VALUES (p_player,current_set,p_ascendancy)
      ON CONFLICT DO NOTHING;
    INSERT INTO collector.player_ascendancies(player_id,set_id,ascendancy) VALUES (p_player,current_set,p_ascendancy)
      ON CONFLICT (player_id,set_id) DO UPDATE SET ascendancy=EXCLUDED.ascendancy, chosen_at=EXCLUDED.chosen_at;
  END IF;
  INSERT INTO collector.admin_audit(request_id,actor,action,payload,result)
    VALUES (p_request,p_actor,'ascendancy',body,jsonb_build_object('updated',true));
  RETURN jsonb_build_object('updated',true);
END;
$$;

-- Karui Guardian: a shield bought with orbs, consumed by the first threat.
CREATE OR REPLACE FUNCTION collector.karui_buy_shield(p_player text, p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  coins integer;
  price integer := collector.setting('karui.shield_cost');
BEGIN
  IF p_player IS NULL OR p_request IS NULL THEN RAISE EXCEPTION 'Invalid shield' USING ERRCODE='22023'; END IF;
  SELECT vaal_orbs INTO coins FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  IF EXISTS (SELECT 1 FROM collector.karui_shields WHERE request_id=p_request) THEN
    IF NOT EXISTS (SELECT 1 FROM collector.karui_shields WHERE request_id=p_request AND player_id=p_player) THEN
      RAISE EXCEPTION 'Conflicting shield request' USING ERRCODE='22023';
    END IF;
    RETURN collector.ascendancy_state(p_player);
  END IF;
  IF collector.current_ascendancy(p_player) IS DISTINCT FROM 'karui_guardian' THEN
    RAISE EXCEPTION 'Only a Karui Guardian can raise a shield' USING ERRCODE='P0002';
  END IF;
  IF EXISTS (SELECT 1 FROM collector.karui_shields WHERE player_id=p_player AND consumed_at IS NULL) THEN
    RAISE EXCEPTION 'A shield is already active' USING ERRCODE='P0001';
  END IF;
  IF coins IS NULL OR coins < price THEN RAISE EXCEPTION 'Not enough Vaal Orbs' USING ERRCODE='P0001'; END IF;
  UPDATE collector.players SET vaal_orbs=vaal_orbs-price WHERE twitch_id=p_player;
  INSERT INTO collector.karui_shields(request_id,player_id,set_id)
    SELECT p_request, p_player, active_set FROM collector.season WHERE singleton;
  RETURN collector.ascendancy_state(p_player);
END;
$$;

-- Consumes the shield of a Karui facing a threat, and returns the line of the ancestors (NULL if
-- nothing protects the player). Used by the Altar and by the events of the chat.
CREATE OR REPLACE FUNCTION collector.karui_absorb(p_player text, p_threat text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  IF collector.current_ascendancy(p_player) IS DISTINCT FROM 'karui_guardian' THEN RETURN NULL; END IF;
  UPDATE collector.karui_shields SET consumed_at=statement_timestamp(), consumed_by=left(p_threat, 120)
    WHERE player_id=p_player AND consumed_at IS NULL;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN (SELECT line FROM collector.ascendancy_lines WHERE kind='karui_shield' ORDER BY random() LIMIT 1);
END;
$$;

-- The solo Altar with the passives: the Karui shield turns a destruction or a lost shine into
-- nothing; a Priest's destroyed card goes into reprieve instead of disappearing for good.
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
  IF rolled IN ('destroyed','lose_foil') AND collector.karui_absorb(p_player, 'altar:' || p_request) IS NOT NULL THEN
    blocked := rolled;
    result := 'nothing';
  END IF;
  SELECT a.applied_outcome, a.result_uid INTO result, replacement
    FROM collector.apply_outcome(p_player, p_uid, p_foil, result, current_set) a;
  IF result='destroyed' AND collector.current_ascendancy(p_player)='vaal_priest' THEN
    INSERT INTO collector.priest_reprieves(player_id,set_id,uid,foil,corruption_request,expires_at)
      VALUES (p_player,current_set,p_uid,p_foil,p_request,
        statement_timestamp() + make_interval(mins => collector.setting('priest.reprieve_minutes')::integer))
      RETURNING id INTO reprieve;
  END IF;
  UPDATE collector.players SET vaal_orbs=vaal_orbs-1, atlas_influence=atlas_influence AND p_foil WHERE twitch_id=p_player;
  SELECT * INTO gauge FROM collector.no_balls_debit(p_player, statement_timestamp());
  INSERT INTO collector.corruptions(player_id,request_id,set_id,uid,foil,outcome,result_uid,no_balls_before,no_balls_after,blocked_outcome,reprieve_id)
    VALUES(p_player,p_request,current_set,p_uid,p_foil,result,replacement,gauge.before_points,gauge.after_points,blocked,reprieve)
    RETURNING * INTO record;
  RETURN record;
END;
$$;

-- Vaal Priest: buys back a card in reprieve and corrupts it again at once, in one transaction.
-- The new Vaal is a real corruption: it can destroy the card again, and a new reprieve begins.
CREATE OR REPLACE FUNCTION collector.priest_redeem(p_player text, p_request uuid, p_reprieve uuid)
RETURNS collector.corruptions LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  coins integer;
  held collector.priest_reprieves%ROWTYPE;
  price integer := collector.setting('priest.redeem_cost');
  record collector.corruptions%ROWTYPE;
BEGIN
  IF p_player IS NULL OR p_request IS NULL OR p_reprieve IS NULL THEN
    RAISE EXCEPTION 'Invalid redemption' USING ERRCODE='22023';
  END IF;
  SELECT vaal_orbs INTO coins FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  SELECT * INTO held FROM collector.priest_reprieves WHERE id=p_reprieve AND player_id=p_player FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown reprieve' USING ERRCODE='P0002'; END IF;
  IF held.redeemed_by IS NOT NULL THEN
    IF held.redeemed_by <> p_request THEN RAISE EXCEPTION 'The card was already bought back' USING ERRCODE='P0001'; END IF;
    SELECT * INTO record FROM collector.corruptions WHERE player_id=p_player AND request_id=p_request;
    RETURN record;
  END IF;
  IF held.expires_at <= statement_timestamp() THEN RAISE EXCEPTION 'The reprieve is over' USING ERRCODE='P0001'; END IF;
  IF collector.current_ascendancy(p_player) IS DISTINCT FROM 'vaal_priest' THEN
    RAISE EXCEPTION 'Only a Vaal Priest can buy a card back' USING ERRCODE='P0002';
  END IF;
  IF coins IS NULL OR coins < price + 1 THEN RAISE EXCEPTION 'Not enough Vaal Orbs' USING ERRCODE='P0001'; END IF;
  UPDATE collector.players SET vaal_orbs=vaal_orbs-price WHERE twitch_id=p_player;
  UPDATE collector.priest_reprieves SET redeemed_by=p_request, redeemed_at=statement_timestamp() WHERE id=p_reprieve;
  INSERT INTO collector.inventory(player_id,uid,foil,quantity) VALUES (p_player,held.uid,held.foil,1)
    ON CONFLICT (player_id,uid,foil) DO UPDATE SET quantity=collector.inventory.quantity+1;
  RETURN collector.corrupt_card(p_player, p_request, held.uid, held.foil);
END;
$$;

-- Vaal Priest: more orbs at the first claim of the day.
CREATE OR REPLACE FUNCTION collector.claim_vaals(p_event text, p_player text, p_login text, p_requested integer)
RETURNS TABLE(batches integer, balance integer) LANGUAGE plpgsql AS $$
DECLARE
  today date := collector.game_day(statement_timestamp());
  recorded collector.vaal_claims%ROWTYPE;
  granted integer;
  first_today boolean;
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
    first_today := NOT EXISTS (SELECT 1 FROM collector.vaal_claims c WHERE c.player_id=p_player AND c.period=today AND c.batches>0);
    SELECT LEAST(p_requested, GREATEST(0, 5 + COALESCE((SELECT vaals FROM collector.admin_quota_bonus WHERE player_id=p_player AND period=today),0)-COALESCE(sum(c.batches),0))) INTO granted
      FROM collector.vaal_claims c WHERE c.player_id=p_player AND c.period=today;
    INSERT INTO collector.vaal_claims VALUES (p_event,p_player,today,granted);
    UPDATE collector.players SET vaal_orbs=vaal_orbs+granted*5
        + CASE WHEN granted > 0 AND first_today AND collector.current_ascendancy(p_player)='vaal_priest'
            THEN collector.setting('priest.daily_bonus')::integer ELSE 0 END,
      login=CASE WHEN login_observed_at<statement_timestamp() THEN lower(p_login) ELSE login END,
      login_observed_at=GREATEST(login_observed_at,statement_timestamp())
      WHERE twitch_id=p_player;
  END IF;
  RETURN QUERY SELECT granted,vaal_orbs FROM collector.players WHERE twitch_id=p_player;
END;
$$;

REVOKE EXECUTE ON FUNCTION collector.karui_absorb(text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.ascendancy_state(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.choose_ascendancy(text,uuid,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_set_ascendancy(text,uuid,text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.karui_buy_shield(text,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.priest_redeem(text,uuid,uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION collector.corrupt_card(text,uuid,integer,boolean) FROM PUBLIC;

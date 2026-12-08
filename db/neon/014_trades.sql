-- The marketplace: a player offers a normal duplicate, set aside, against a normal card of the
-- same tier they do not have. Another player picks one of their own duplicates that fits, and the
-- two cards change hands at once. Spec: docs/ECHANGES.md. Every number is a game setting.

INSERT INTO collector.game_settings AS s (key,section,position,label,help,unit,total_group,value,default_value,minimum,maximum)
SELECT key,'trades',position,label,help,unit,NULL,default_value,default_value,minimum,maximum FROM (VALUES
  ('trades.registry_percent',10,'Registre requis','Part du registre à posséder pour proposer ou accepter un échange.','percent',20,0,100),
  ('trades.daily_limit',11,'Échanges par jour','Échanges conclus par joueur et par jour, qu’il propose ou qu’il accepte.','count',3,1,50),
  ('trades.offer_days',12,'Durée d’une offre','Au-delà, l’offre expire et la carte revient à son propriétaire.','days',7,1,60),
  ('trades.max_open_offers',13,'Offres ouvertes par joueur','Nombre d’offres qu’un joueur peut avoir en même temps.','count',5,1,50)
) AS seed(key,position,label,help,unit,default_value,minimum,maximum)
ON CONFLICT (key) DO UPDATE SET section=EXCLUDED.section, position=EXCLUDED.position, label=EXCLUDED.label,
  help=EXCLUDED.help, unit=EXCLUDED.unit, default_value=EXCLUDED.default_value,
  minimum=EXCLUDED.minimum, maximum=EXCLUDED.maximum,
  value=LEAST(GREATEST(s.value,EXCLUDED.minimum),EXCLUDED.maximum);

-- An offer, and once accepted, the trade itself: the history the Explorer feat counts.
CREATE TABLE IF NOT EXISTS collector.trade_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL UNIQUE,
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  set_id text NOT NULL REFERENCES collector.sets(id),
  uid integer NOT NULL REFERENCES collector.cards(uid),
  tier text NOT NULL,
  escrow_id uuid,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','accepted','withdrawn','expired')),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  expires_at timestamptz NOT NULL,
  closed_at timestamptz,
  partner_id text REFERENCES collector.players(twitch_id),
  partner_uid integer REFERENCES collector.cards(uid),
  accept_request uuid UNIQUE,
  accepted_day date
);
CREATE INDEX IF NOT EXISTS trade_offers_open ON collector.trade_offers(tier, created_at DESC) WHERE status='open';
CREATE INDEX IF NOT EXISTS trade_offers_player ON collector.trade_offers(player_id, created_at DESC);
CREATE INDEX IF NOT EXISTS trade_offers_partner ON collector.trade_offers(partner_id, accepted_day);

-- Gives back the cards of the offers past their date. Called before any read or move of the market.
CREATE OR REPLACE FUNCTION collector.expire_trade_offers()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  offer collector.trade_offers%ROWTYPE;
  expired integer := 0;
BEGIN
  FOR offer IN SELECT * FROM collector.trade_offers WHERE status='open' AND expires_at <= statement_timestamp()
      ORDER BY player_id FOR UPDATE SKIP LOCKED LOOP
    PERFORM 1 FROM collector.players WHERE twitch_id=offer.player_id FOR NO KEY UPDATE;
    PERFORM collector.escrow_release(offer.escrow_id);
    UPDATE collector.trade_offers SET status='expired', closed_at=statement_timestamp(), escrow_id=NULL WHERE id=offer.id;
    expired := expired + 1;
  END LOOP;
  RETURN expired;
END;
$$;

CREATE OR REPLACE FUNCTION collector.trades_today(p_player text)
RETURNS integer LANGUAGE sql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT count(*)::integer FROM collector.trade_offers
  WHERE status='accepted' AND accepted_day=collector.game_day(statement_timestamp())
    AND (player_id=p_player OR partner_id=p_player)
$$;

-- Normal copies a player could give away while keeping one: their duplicates.
CREATE OR REPLACE FUNCTION collector.normal_duplicates(p_player text)
RETURNS TABLE(uid integer, tier text, quantity integer) LANGUAGE sql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT i.uid, c.tier, i.quantity FROM collector.inventory i JOIN collector.cards c USING (uid)
  JOIN collector.sets s ON s.id=c.set_id JOIN collector.season a ON a.singleton AND (c.set_id=a.active_set OR s.shared)
  WHERE i.player_id=p_player AND NOT i.foil AND i.quantity >= 2
$$;

CREATE OR REPLACE FUNCTION collector.trade_offer_create(p_player text, p_request uuid, p_uid integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  existing collector.trade_offers%ROWTYPE;
  card_tier text;
  created uuid := gen_random_uuid();
BEGIN
  IF p_player IS NULL OR p_request IS NULL OR p_uid IS NULL THEN RAISE EXCEPTION 'Invalid offer' USING ERRCODE='22023'; END IF;
  PERFORM collector.expire_trade_offers();
  PERFORM 1 FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not enough of the registry' USING ERRCODE='P0001'; END IF;
  SELECT * INTO existing FROM collector.trade_offers WHERE request_id=p_request;
  IF FOUND THEN
    IF (existing.player_id, existing.uid) IS DISTINCT FROM (p_player, p_uid) THEN
      RAISE EXCEPTION 'Conflicting offer request' USING ERRCODE='22023';
    END IF;
    RETURN existing.id;
  END IF;
  IF collector.registry_percent(p_player) < collector.setting('trades.registry_percent') THEN
    RAISE EXCEPTION 'Not enough of the registry' USING ERRCODE='P0001';
  END IF;
  IF (SELECT count(*) FROM collector.trade_offers WHERE player_id=p_player AND status='open') >= collector.setting('trades.max_open_offers') THEN
    RAISE EXCEPTION 'Too many open offers' USING ERRCODE='P0001';
  END IF;
  SELECT d.tier INTO card_tier FROM collector.normal_duplicates(p_player) d WHERE d.uid=p_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Only a normal duplicate can be offered' USING ERRCODE='P0002'; END IF;
  INSERT INTO collector.trade_offers(id,request_id,player_id,set_id,uid,tier,escrow_id,expires_at)
    SELECT created, p_request, p_player, active_set, p_uid, card_tier,
      collector.escrow_take(p_player, p_uid, false, 'trade', created::text),
      statement_timestamp() + make_interval(days => collector.setting('trades.offer_days')::integer)
    FROM collector.season WHERE singleton;
  RETURN created;
END;
$$;

CREATE OR REPLACE FUNCTION collector.trade_offer_withdraw(p_player text, p_offer uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  offer collector.trade_offers%ROWTYPE;
BEGIN
  PERFORM 1 FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  SELECT * INTO offer FROM collector.trade_offers WHERE id=p_offer AND player_id=p_player FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown offer' USING ERRCODE='P0002'; END IF;
  IF offer.status <> 'open' THEN RETURN; END IF;
  PERFORM collector.escrow_release(offer.escrow_id);
  UPDATE collector.trade_offers SET status='withdrawn', closed_at=statement_timestamp(), escrow_id=NULL WHERE id=p_offer;
END;
$$;

-- Accepts an offer with one of the player's own normal duplicates of the same tier, a card the
-- author does not have. Both players are locked in a stable order; a replay changes nothing.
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
    OR EXISTS (SELECT 1 FROM collector.synthesised_inventory WHERE player_id=offer.player_id AND uid=p_uid) THEN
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

-- The market as one player sees it: the open offers with the duplicates they could give for
-- each one, their own offers, and their trades of the day.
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
            AND NOT EXISTS (SELECT 1 FROM collector.synthesised_inventory w WHERE w.player_id=o.player_id AND w.uid=d.uid)), '[]'::jsonb))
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

-- The Explorer feat: distinct partners of concluded trades this season.
CREATE OR REPLACE FUNCTION collector.trade_partners(p_player text)
RETURNS integer LANGUAGE plpgsql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  RETURN (SELECT count(DISTINCT CASE WHEN o.player_id=p_player THEN o.partner_id ELSE o.player_id END)::integer
    FROM collector.trade_offers o JOIN collector.season s ON s.singleton AND s.active_set=o.set_id
    WHERE o.status='accepted' AND (o.player_id=p_player OR o.partner_id=p_player));
END;
$$;

REVOKE ALL ON FUNCTION collector.expire_trade_offers() FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.trade_offer_create(text,uuid,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.trade_offer_withdraw(text,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.trade_offer_accept(text,uuid,uuid,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.trade_market(text) FROM PUBLIC;

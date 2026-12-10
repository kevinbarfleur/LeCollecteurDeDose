-- The full sheet of a player for the admin (season 2): ascendancy and feats, the powers worn (Karui
-- shield, Priest reprieve and held card, Explorer runes and wards), No Balls, the Marché, the cards
-- set aside and the last Vaals. And the admin's hand on those powers, each action audited once.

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
        'source', source, 'blocked', blocked_outcome, 'createdAt', created_at) ORDER BY created_at DESC)
      FROM (SELECT * FROM collector.corruptions WHERE player_id=p_player AND set_id=current_set ORDER BY created_at DESC LIMIT 8) c), '[]'));
END;
$$;

CREATE OR REPLACE FUNCTION collector.admin_player_power(p_actor text, p_request uuid, p_player text, p_action text, p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  current_set text := (SELECT active_set FROM collector.season WHERE singleton);
  prior collector.admin_audit%ROWTYPE;
  wanted text := p_data->>'ascendancy';
  changed integer := 0;
  amount integer;
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' OR p_request IS NULL OR p_player IS NULL
    OR p_action NOT IN ('unlock','lock','shield_give','shield_remove','reprieve_release','hold_clear','runes','ward_remove','offer_withdraw') THEN
    RAISE EXCEPTION 'Invalid player action' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('collector:season-admin'));
  SELECT * INTO prior FROM collector.admin_audit WHERE request_id=p_request;
  IF FOUND THEN RETURN prior.result; END IF;
  PERFORM 1 FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Player not found' USING ERRCODE='22023'; END IF;

  IF p_action IN ('unlock','lock') AND (wanted IS NULL OR wanted NOT IN ('vaal_priest','perandus_gambler','kalguuran_explorer','karui_guardian')) THEN
    RAISE EXCEPTION 'Invalid ascendancy' USING ERRCODE='22023';
  END IF;
  IF p_action='unlock' THEN
    INSERT INTO collector.ascendancy_unlocks(player_id,set_id,ascendancy) VALUES (p_player,current_set,wanted) ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS changed = ROW_COUNT;
  ELSIF p_action='lock' THEN
    IF collector.current_ascendancy(p_player)=wanted THEN RAISE EXCEPTION 'The ascendancy is worn' USING ERRCODE='22023'; END IF;
    DELETE FROM collector.ascendancy_unlocks WHERE player_id=p_player AND set_id=current_set AND ascendancy_unlocks.ascendancy=wanted;
    GET DIAGNOSTICS changed = ROW_COUNT;
  ELSIF p_action='shield_give' THEN
    IF EXISTS (SELECT 1 FROM collector.karui_shields WHERE player_id=p_player AND consumed_at IS NULL) THEN
      RAISE EXCEPTION 'A shield is already active' USING ERRCODE='22023';
    END IF;
    INSERT INTO collector.karui_shields(request_id,player_id,set_id) VALUES (p_request,p_player,current_set);
    changed := 1;
  ELSIF p_action='shield_remove' THEN
    UPDATE collector.karui_shields SET consumed_at=statement_timestamp(), consumed_by='admin:' || p_actor
      WHERE player_id=p_player AND consumed_at IS NULL;
    GET DIAGNOSTICS changed = ROW_COUNT;
  ELSIF p_action='reprieve_release' THEN
    UPDATE collector.priest_reprieves SET released_at=statement_timestamp(), expires_at=LEAST(expires_at, statement_timestamp())
      WHERE player_id=p_player AND redeemed_by IS NULL AND released_at IS NULL AND expires_at > statement_timestamp();
    GET DIAGNOSTICS changed = ROW_COUNT;
  ELSIF p_action='hold_clear' THEN
    UPDATE collector.priest_reprieves SET revaaled_by=p_request
      WHERE player_id=p_player AND redeemed_by IS NOT NULL AND revaaled_by IS NULL;
    GET DIAGNOSTICS changed = ROW_COUNT;
  ELSIF p_action='runes' THEN
    amount := (p_data->>'amount')::integer;
    IF amount IS NULL OR amount NOT BETWEEN -99 AND 99 OR amount = 0
      OR NOT EXISTS (SELECT 1 FROM collector.explorer_runes WHERE id=p_data->>'rune') THEN
      RAISE EXCEPTION 'Invalid runes' USING ERRCODE='22023';
    END IF;
    -- A rune held is a positive quantity: taking the last ones away removes the line.
    UPDATE collector.rune_inventory SET quantity=quantity + amount WHERE player_id=p_player AND rune_id=p_data->>'rune' AND quantity + amount > 0;
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed = 0 THEN
      IF amount > 0 THEN
        INSERT INTO collector.rune_inventory(player_id,rune_id,quantity) VALUES (p_player, p_data->>'rune', amount)
          ON CONFLICT (player_id,rune_id) DO NOTHING;
      ELSE
        DELETE FROM collector.rune_inventory WHERE player_id=p_player AND rune_id=p_data->>'rune';
      END IF;
      changed := 1;
    END IF;
  ELSIF p_action='ward_remove' THEN
    UPDATE collector.card_wards SET consumed_at=statement_timestamp(), consumed_by='admin:' || p_actor
      WHERE player_id=p_player AND consumed_at IS NULL AND uid=(p_data->>'uid')::integer AND foil=(p_data->>'foil')::boolean;
    GET DIAGNOSTICS changed = ROW_COUNT;
  ELSIF p_action='offer_withdraw' THEN
    IF NOT EXISTS (SELECT 1 FROM collector.trade_offers WHERE id=(p_data->>'offer')::uuid AND player_id=p_player AND status='open') THEN
      RAISE EXCEPTION 'Unknown offer' USING ERRCODE='22023';
    END IF;
    PERFORM collector.trade_offer_withdraw(p_player, (p_data->>'offer')::uuid);
    changed := 1;
  END IF;

  INSERT INTO collector.admin_audit(request_id,actor,action,payload,result)
    VALUES (p_request,p_actor,'player_power',jsonb_build_object('player',p_player,'action',p_action,'data',p_data),jsonb_build_object('changed',changed));
  RETURN jsonb_build_object('changed',changed);
END;
$$;

REVOKE ALL ON FUNCTION collector.admin_player_sheet(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_player_power(text,uuid,text,text,jsonb) FROM PUBLIC;

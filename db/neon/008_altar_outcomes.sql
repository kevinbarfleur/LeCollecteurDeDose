-- The Altar is split in two: rolling an outcome, and applying an outcome to a card.
-- Every way of corrupting a card (the solo Altar, the Temple, live sacrifices, ascendancy
-- passives) goes through collector.apply_outcome, so no path can bypass the inventory rules.

CREATE OR REPLACE FUNCTION collector.roll_outcome(p_foil boolean, p_atlas boolean)
RETURNS text LANGUAGE plpgsql VOLATILE
SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  roll double precision := random();
BEGIN
  IF p_foil IS NULL OR p_atlas IS NULL THEN
    RAISE EXCEPTION 'Invalid roll' USING ERRCODE='22023';
  END IF;
  IF p_foil THEN
    RETURN CASE WHEN roll<.1 THEN 'synthesised' WHEN roll<.6 THEN 'lose_foil' ELSE 'destroyed' END;
  END IF;
  RETURN CASE WHEN roll < CASE WHEN p_atlas THEN .3 ELSE .4 END THEN 'nothing' WHEN roll<.6 THEN 'foil'
    WHEN roll<.75 THEN 'destroyed' WHEN roll<.9 THEN 'transform' ELSE 'duplicate' END;
END;
$$;

-- Applies one outcome to one copy of a card the player owns. A transformation or a duplicate
-- keeps the finish of the card; a transformation with no possible replacement becomes nothing.
-- The caller holds the player lock and has checked that the card may be corrupted.
CREATE OR REPLACE FUNCTION collector.apply_outcome(
  p_player text, p_uid integer, p_foil boolean, p_outcome text, p_set text,
  OUT applied_outcome text, OUT result_uid integer)
LANGUAGE plpgsql VOLATILE
SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  IF p_player IS NULL OR p_uid IS NULL OR p_foil IS NULL OR p_set IS NULL OR p_outcome IS NULL
    OR NOT (p_outcome IN ('nothing','destroyed','transform','duplicate')
      OR (p_outcome='foil' AND NOT p_foil)
      OR (p_outcome IN ('synthesised','lose_foil') AND p_foil)) THEN
    RAISE EXCEPTION 'Outcome cannot apply to this card' USING ERRCODE='22023';
  END IF;
  PERFORM 1 FROM collector.inventory WHERE player_id=p_player AND uid=p_uid AND foil=p_foil AND quantity>0;
  IF NOT FOUND THEN RAISE EXCEPTION 'Card unavailable for corruption' USING ERRCODE='P0002'; END IF;

  applied_outcome := p_outcome;
  IF applied_outcome='transform' THEN
    SELECT c.uid INTO result_uid FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id
      WHERE c.uid<>p_uid AND c.enabled AND (c.set_id=p_set OR s.shared)
      ORDER BY -ln(1-random())/c.weight LIMIT 1;
    IF result_uid IS NULL THEN applied_outcome := 'nothing'; END IF;
  END IF;
  IF applied_outcome NOT IN ('nothing','duplicate') THEN
    UPDATE collector.inventory SET quantity=quantity-1 WHERE player_id=p_player AND uid=p_uid AND foil=p_foil;
    DELETE FROM collector.inventory WHERE player_id=p_player AND uid=p_uid AND foil=p_foil AND quantity=0;
  END IF;
  IF applied_outcome IN ('foil','lose_foil','transform','duplicate') THEN
    INSERT INTO collector.inventory(player_id,uid,foil,quantity)
      VALUES (p_player, COALESCE(result_uid,p_uid),
        CASE applied_outcome WHEN 'foil' THEN true WHEN 'lose_foil' THEN false ELSE p_foil END, 1)
      ON CONFLICT (player_id,uid,foil) DO UPDATE SET quantity=collector.inventory.quantity+1;
  ELSIF applied_outcome='synthesised' THEN
    INSERT INTO collector.synthesised_inventory VALUES (p_player,p_uid,1)
      ON CONFLICT (player_id,uid) DO UPDATE SET quantity=collector.synthesised_inventory.quantity+1;
  END IF;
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

  result := collector.roll_outcome(p_foil, atlas);
  -- Ascendancy passives will change the outcome here, before it touches the inventory.
  SELECT a.applied_outcome, a.result_uid INTO result, replacement
    FROM collector.apply_outcome(p_player, p_uid, p_foil, result, current_set) a;
  UPDATE collector.players SET vaal_orbs=vaal_orbs-1, atlas_influence=atlas_influence AND p_foil WHERE twitch_id=p_player;
  INSERT INTO collector.corruptions(player_id,request_id,set_id,uid,foil,outcome,result_uid)
    VALUES(p_player,p_request,current_set,p_uid,p_foil,result,replacement) RETURNING * INTO record;
  RETURN record;
END;
$$;

REVOKE EXECUTE ON FUNCTION collector.roll_outcome(boolean,boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION collector.apply_outcome(text,integer,boolean,text,text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION collector.corrupt_card(text,uuid,integer,boolean) FROM PUBLIC;

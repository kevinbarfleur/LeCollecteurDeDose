-- Vaal Priest, the saved card (docs/ASCENDANCES.md, Vaal Priest): when the Altar destroys a card of
-- a Priest, the player chooses at once. Let it go, and the destruction is final. Save it, for the
-- price of the setting priest.redeem_cost, and the card comes back to their hand, held: it is the
-- one card they may put under the Vaal until they have done so. Leaving the page changes nothing;
-- the database refuses any other corruption while a card is held. If the Vaal destroys it again,
-- a new reprieve begins: the loop.

ALTER TABLE collector.priest_reprieves ADD COLUMN IF NOT EXISTS released_at timestamptz;
-- The corruption that settled a saved card (null while it is still held).
ALTER TABLE collector.priest_reprieves ADD COLUMN IF NOT EXISTS revaaled_by uuid;
-- Saved cards bought back by the former flow (priest_redeem) were corrupted at once: settled.
UPDATE collector.priest_reprieves SET revaaled_by = redeemed_by WHERE redeemed_by IS NOT NULL AND revaaled_by IS NULL;
CREATE INDEX IF NOT EXISTS priest_reprieves_held ON collector.priest_reprieves(player_id) WHERE redeemed_by IS NOT NULL AND revaaled_by IS NULL;

-- The card a Priest holds for the Vaal, if any.
CREATE OR REPLACE FUNCTION collector.priest_hold(p_player text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT jsonb_build_object('id', r.id, 'uid', r.uid, 'foil', r.foil, 'savedAt', r.redeemed_at)
    FROM collector.priest_reprieves r
   WHERE r.player_id = p_player AND r.redeemed_by IS NOT NULL AND r.revaaled_by IS NULL
   ORDER BY r.redeemed_at DESC LIMIT 1
$$;

-- Saves a card in reprieve: pays the price, puts the card back in the hand, held for the Vaal.
-- One request id, one payment: a retried click returns the same answer.
CREATE OR REPLACE FUNCTION collector.priest_save(p_player text, p_request uuid, p_reprieve uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  coins integer;
  held collector.priest_reprieves%ROWTYPE;
  price integer := collector.setting('priest.redeem_cost');
BEGIN
  IF p_player IS NULL OR p_request IS NULL OR p_reprieve IS NULL THEN
    RAISE EXCEPTION 'Invalid redemption' USING ERRCODE='22023';
  END IF;
  SELECT vaal_orbs INTO coins FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  SELECT * INTO held FROM collector.priest_reprieves WHERE id=p_reprieve AND player_id=p_player FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown reprieve' USING ERRCODE='P0002'; END IF;
  IF held.redeemed_by IS NOT NULL THEN
    IF held.redeemed_by <> p_request THEN RAISE EXCEPTION 'The card was already bought back' USING ERRCODE='P0001'; END IF;
    RETURN jsonb_build_object('uid', held.uid, 'foil', held.foil, 'orbs', coins);
  END IF;
  IF held.released_at IS NOT NULL OR held.expires_at <= statement_timestamp() THEN
    RAISE EXCEPTION 'The reprieve is over' USING ERRCODE='P0001';
  END IF;
  IF collector.current_ascendancy(p_player) IS DISTINCT FROM 'vaal_priest' THEN
    RAISE EXCEPTION 'Only a Vaal Priest can buy a card back' USING ERRCODE='P0002';
  END IF;
  -- The price, and one orb left for the Vaal that the card now owes.
  IF coins IS NULL OR coins < price + 1 THEN RAISE EXCEPTION 'Not enough Vaal Orbs' USING ERRCODE='P0001'; END IF;
  UPDATE collector.players SET vaal_orbs=vaal_orbs-price WHERE twitch_id=p_player;
  UPDATE collector.priest_reprieves SET redeemed_by=p_request, redeemed_at=statement_timestamp() WHERE id=p_reprieve;
  INSERT INTO collector.inventory(player_id,uid,foil,quantity) VALUES (p_player,held.uid,held.foil,1)
    ON CONFLICT (player_id,uid,foil) DO UPDATE SET quantity=collector.inventory.quantity+1;
  RETURN jsonb_build_object('uid', held.uid, 'foil', held.foil, 'orbs', coins - price);
END;
$$;

-- Lets a card in reprieve go: its destruction is final.
CREATE OR REPLACE FUNCTION collector.priest_release(p_player text, p_reprieve uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  UPDATE collector.priest_reprieves SET released_at=statement_timestamp(), expires_at=LEAST(expires_at, statement_timestamp())
   WHERE id=p_reprieve AND player_id=p_player AND redeemed_by IS NULL AND released_at IS NULL;
  RETURN jsonb_build_object('released', FOUND);
END;
$$;

-- While a card is held, it is the only one its owner may corrupt; corrupting it settles the hold.
-- In the corruption's own transaction: a refused corruption is undone whole.
CREATE OR REPLACE FUNCTION collector.priest_hold_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  held collector.priest_reprieves%ROWTYPE;
BEGIN
  SELECT * INTO held FROM collector.priest_reprieves
   WHERE player_id=NEW.player_id AND redeemed_by IS NOT NULL AND revaaled_by IS NULL
   ORDER BY redeemed_at DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF (NEW.uid, NEW.foil) IS DISTINCT FROM (held.uid, held.foil) THEN
    RAISE EXCEPTION 'A card is held for the Vaal' USING ERRCODE='P0001';
  END IF;
  UPDATE collector.priest_reprieves SET revaaled_by=NEW.request_id WHERE id=held.id;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS priest_hold_guard ON collector.corruptions;
CREATE TRIGGER priest_hold_guard BEFORE INSERT ON collector.corruptions FOR EACH ROW EXECUTE FUNCTION collector.priest_hold_guard();

REVOKE ALL ON FUNCTION collector.priest_hold(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.priest_save(text,uuid,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.priest_release(text,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.priest_hold_guard() FROM PUBLIC;

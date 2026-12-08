-- Escrow: a card set aside for the Temple or a trade offer leaves the inventory for this table.
-- Nothing that removes cards from the inventory (the Altar, chat events, trades) can reach it,
-- by construction. It still belongs to its player: displays read collector.owned_cards.

CREATE TABLE IF NOT EXISTS collector.escrow (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  uid integer NOT NULL REFERENCES collector.cards(uid),
  foil boolean NOT NULL,
  holder_kind text NOT NULL CHECK (holder_kind IN ('temple','trade')),
  holder_id text NOT NULL CHECK (length(holder_id) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  -- One card per player and per holder: one placement per Temple session, one card per offer.
  UNIQUE (holder_kind, holder_id, player_id)
);
CREATE INDEX IF NOT EXISTS escrow_player ON collector.escrow(player_id);

-- Every copy a player owns, wherever it lies. reserved counts the copies set aside.
CREATE OR REPLACE VIEW collector.owned_cards AS
SELECT player_id, uid, foil, sum(quantity)::integer AS quantity, sum(reserved)::integer AS reserved
FROM (
  SELECT player_id, uid, foil, quantity, 0 AS reserved FROM collector.inventory WHERE quantity>0
  UNION ALL
  SELECT player_id, uid, foil, 1, 1 FROM collector.escrow
) copies
GROUP BY player_id, uid, foil;

-- Sets one copy aside. The caller holds the player lock (FOR NO KEY UPDATE on collector.players).
CREATE OR REPLACE FUNCTION collector.escrow_take(p_player text, p_uid integer, p_foil boolean, p_kind text, p_holder text)
RETURNS uuid LANGUAGE plpgsql VOLATILE
SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  taken uuid;
BEGIN
  IF p_player IS NULL OR p_uid IS NULL OR p_foil IS NULL OR p_kind IS NULL OR p_holder IS NULL THEN
    RAISE EXCEPTION 'Invalid escrow' USING ERRCODE='22023';
  END IF;
  UPDATE collector.inventory SET quantity=quantity-1
    WHERE player_id=p_player AND uid=p_uid AND foil=p_foil AND quantity>0;
  IF NOT FOUND THEN RAISE EXCEPTION 'Card unavailable for escrow' USING ERRCODE='P0002'; END IF;
  DELETE FROM collector.inventory WHERE player_id=p_player AND uid=p_uid AND foil=p_foil AND quantity=0;
  INSERT INTO collector.escrow(player_id,uid,foil,holder_kind,holder_id)
    VALUES (p_player,p_uid,p_foil,p_kind,p_holder) RETURNING id INTO taken;
  RETURN taken;
END;
$$;

-- Gives a copy back to its owner's inventory. Returns false if it was already released.
CREATE OR REPLACE FUNCTION collector.escrow_release(p_id uuid)
RETURNS boolean LANGUAGE plpgsql VOLATILE
SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  held collector.escrow%ROWTYPE;
BEGIN
  DELETE FROM collector.escrow WHERE id=p_id RETURNING * INTO held;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO collector.inventory(player_id,uid,foil,quantity) VALUES (held.player_id,held.uid,held.foil,1)
    ON CONFLICT (player_id,uid,foil) DO UPDATE SET quantity=collector.inventory.quantity+1;
  RETURN true;
END;
$$;

-- The admin player search counts every card, set aside or not.
CREATE OR REPLACE FUNCTION collector.admin_player(p_login text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  WITH matches AS (
    SELECT twitch_id,login,vaal_orbs,
      collector.remaining_packs(twitch_id,statement_timestamp()) AS remaining,
      (SELECT COALESCE(sum(quantity),0)::int FROM collector.owned_cards WHERE player_id=p.twitch_id)
      + (SELECT COALESCE(sum(quantity),0)::int FROM collector.synthesised_inventory WHERE player_id=p.twitch_id) AS cards
    FROM collector.players p WHERE twitch_id=p_login OR login=lower(p_login)
  )
  SELECT COALESCE(jsonb_agg(to_jsonb(matches)), '[]'::jsonb) FROM matches
$$;

REVOKE EXECUTE ON FUNCTION collector.escrow_take(text,integer,boolean,text,text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION collector.escrow_release(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_player(text) FROM PUBLIC;

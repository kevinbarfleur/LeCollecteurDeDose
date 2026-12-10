-- Withdrawing an offer someone has just taken must say so: before, the withdrawal returned quietly
-- and the market showed "offer withdrawn" for a card that had left with its new owner. A repeated
-- withdrawal of a withdrawn offer stays quiet (a retried click).
CREATE OR REPLACE FUNCTION collector.trade_offer_withdraw(p_player text, p_offer uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  offer collector.trade_offers%ROWTYPE;
BEGIN
  PERFORM 1 FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  SELECT * INTO offer FROM collector.trade_offers WHERE id=p_offer AND player_id=p_player FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown offer' USING ERRCODE='P0002'; END IF;
  IF offer.status = 'withdrawn' THEN RETURN; END IF;
  IF offer.status <> 'open' THEN RAISE EXCEPTION 'The offer is no longer open' USING ERRCODE='P0001'; END IF;
  PERFORM collector.escrow_release(offer.escrow_id);
  UPDATE collector.trade_offers SET status='withdrawn', closed_at=statement_timestamp(), escrow_id=NULL WHERE id=p_offer;
END;
$$;

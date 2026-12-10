-- The chat learns what a player drew only once they have seen it: the bot gives the link to the
-- opening (twitch-bot/chat-boosters.mjs), the player opens it on the site, and the first time its
-- cards are all turned (pages/ouverture/[code].vue, or a replay from the Coffre) the site calls
-- collector.reveal_opening. If the opening holds a T0 card, the bot is woken (NOTIFY
-- collector_opening) and reacts in the chat (twitch-bot/opening-reactions.mjs). Replaying an
-- opening never wakes it again.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema='collector' AND table_name='openings' AND column_name='revealed_at') THEN
    ALTER TABLE collector.openings ADD COLUMN revealed_at timestamptz;
    -- The openings made before this existed were already told in the chat, with their cards.
    UPDATE collector.openings SET revealed_at=opened_at;
  END IF;
END
$$;

-- Marks the player's opening as seen, once. Returns whether this call was the first. The bot is told
-- of the T0 cards (best first: the foils), with their name when the admin gave one.
CREATE OR REPLACE FUNCTION collector.reveal_opening(p_player text, p_event text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  who text;
  jackpot jsonb;
BEGIN
  IF p_player IS NULL OR p_event IS NULL THEN RETURN false; END IF;
  UPDATE collector.openings SET revealed_at=now()
    WHERE event_id=p_event AND player_id=p_player AND revealed_at IS NULL;
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT jsonb_agg(jsonb_build_object('uid',d.uid,'foil',d.foil,'name',cd.data->>'name') ORDER BY d.foil DESC, d.pack, d.slot)
    INTO jackpot
    FROM collector.draws d
    JOIN collector.cards c ON c.uid=d.uid
    LEFT JOIN collector.card_descriptors cd ON cd.uid=d.uid
    WHERE d.event_id=p_event AND c.tier='T0';
  IF jackpot IS NOT NULL THEN
    SELECT login INTO who FROM collector.players WHERE twitch_id=p_player;
    PERFORM pg_notify('collector_opening', jsonb_build_object('event',p_event,'login',who,'cards',jackpot)::text);
  END IF;
  RETURN true;
END
$$;
REVOKE ALL ON FUNCTION collector.reveal_opening(text,text) FROM PUBLIC;

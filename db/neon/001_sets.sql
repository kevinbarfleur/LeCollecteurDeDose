CREATE SCHEMA IF NOT EXISTS collector;

CREATE TABLE IF NOT EXISTS collector.sets (
  id text PRIMARY KEY,
  label text NOT NULL,
  shared boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS collector.season (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  active_set text NOT NULL REFERENCES collector.sets(id)
);
CREATE TABLE IF NOT EXISTS collector.cards (
  uid integer PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  set_id text NOT NULL REFERENCES collector.sets(id),
  tier text NOT NULL CHECK (tier IN ('T0','T1','T2','T3')),
  weight numeric NOT NULL CHECK (weight > 0),
  enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS collector.players (
  twitch_id text PRIMARY KEY,
  login text NOT NULL
);
CREATE TABLE IF NOT EXISTS collector.openings (
  event_id text PRIMARY KEY,
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  set_id text NOT NULL REFERENCES collector.sets(id),
  period date NOT NULL,
  packs integer NOT NULL CHECK (packs BETWEEN 0 AND 10),
  opened_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS openings_player_period ON collector.openings(player_id,period);
CREATE TABLE IF NOT EXISTS collector.draws (
  event_id text NOT NULL REFERENCES collector.openings(event_id),
  pack integer NOT NULL,
  slot integer NOT NULL CHECK (slot BETWEEN 1 AND 5),
  uid integer NOT NULL REFERENCES collector.cards(uid),
  foil boolean NOT NULL,
  PRIMARY KEY (event_id,pack,slot)
);
CREATE TABLE IF NOT EXISTS collector.inventory (
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  uid integer NOT NULL REFERENCES collector.cards(uid),
  foil boolean NOT NULL,
  quantity integer NOT NULL CHECK (quantity >= 0),
  PRIMARY KEY (player_id,uid,foil)
);

-- The write, the daily limit and the idempotency record commit together.
CREATE OR REPLACE FUNCTION collector.open_packs(p_event text, p_player text, p_login text, p_requested integer)
RETURNS SETOF collector.draws LANGUAGE plpgsql AS $$
DECLARE
  current_set text;
  usage_day date := ((now() AT TIME ZONE 'Europe/Paris') - interval '21 hours')::date;
  granted integer;
  previous_player text;
  picked collector.cards%ROWTYPE;
  shiny boolean;
BEGIN
  IF p_event IS NULL OR p_event = '' OR p_player IS NULL OR p_player = '' OR
     p_login IS NULL OR p_login = '' OR p_requested IS NULL OR p_requested NOT BETWEEN 1 AND 10 THEN
    RAISE EXCEPTION 'Invalid opening request';
  END IF;
  INSERT INTO collector.players (twitch_id,login) VALUES (p_player,lower(p_login))
    ON CONFLICT (twitch_id) DO UPDATE SET login=EXCLUDED.login;
  SELECT player_id INTO previous_player FROM collector.openings WHERE event_id=p_event;
  IF FOUND THEN
    IF previous_player <> p_player THEN RAISE EXCEPTION 'Conflicting Twitch event'; END IF;
  ELSE
    SELECT s.id INTO STRICT current_set FROM collector.season active
      JOIN collector.sets s ON s.id=active.active_set WHERE NOT s.shared FOR SHARE OF active;
    SELECT LEAST(p_requested, GREATEST(0,10-COALESCE(sum(packs),0))) INTO granted
      FROM collector.openings WHERE player_id=p_player AND period=usage_day;
    INSERT INTO collector.openings (event_id,player_id,set_id,period,packs)
      VALUES (p_event,p_player,current_set,usage_day,granted);
    FOR pack_number IN 1..granted LOOP
      FOR position_number IN 1..5 LOOP
        -- Exponential race implements weighted sampling with replacement.
        SELECT c.* INTO STRICT picked FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id
          WHERE c.enabled AND (c.set_id=current_set OR s.shared) AND (position_number<>1 OR c.tier<>'T3')
          ORDER BY -ln(1-random()) / (c.weight * CASE WHEN position_number=1 AND c.tier='T2' THEN 4 ELSE 1 END)
          LIMIT 1;
        shiny := random() < CASE picked.tier WHEN 'T3' THEN .10 WHEN 'T2' THEN .08 WHEN 'T1' THEN .05 ELSE .01 END;
        INSERT INTO collector.draws VALUES (p_event,pack_number,position_number,picked.uid,shiny);
        INSERT INTO collector.inventory VALUES (p_player,picked.uid,shiny,1)
          ON CONFLICT (player_id,uid,foil) DO UPDATE SET quantity=collector.inventory.quantity+1;
      END LOOP;
    END LOOP;
  END IF;
  RETURN QUERY SELECT d.* FROM collector.draws d WHERE d.event_id=p_event ORDER BY d.pack,d.slot;
END;
$$;

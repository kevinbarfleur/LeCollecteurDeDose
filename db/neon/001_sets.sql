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
CREATE TABLE IF NOT EXISTS collector.season_history (
  effective_at timestamptz PRIMARY KEY,
  set_id text NOT NULL REFERENCES collector.sets(id)
);
INSERT INTO collector.season_history SELECT '-infinity',active_set FROM collector.season
  ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION collector.record_season() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    INSERT INTO collector.season_history VALUES ('-infinity',NEW.active_set) ON CONFLICT DO NOTHING;
  ELSIF NEW.active_set IS DISTINCT FROM OLD.active_set THEN
    INSERT INTO collector.season_history VALUES (clock_timestamp(),NEW.active_set);
  END IF;
  RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER record_season AFTER INSERT OR UPDATE OF active_set ON collector.season
  FOR EACH ROW EXECUTE FUNCTION collector.record_season();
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
ALTER TABLE collector.players ADD COLUMN IF NOT EXISTS login_observed_at timestamptz NOT NULL DEFAULT '-infinity';
UPDATE collector.players p SET login_observed_at=(
  SELECT max(o.opened_at) FROM collector.openings o WHERE o.player_id=p.twitch_id
) WHERE p.login_observed_at='-infinity' AND EXISTS (
  SELECT 1 FROM collector.openings o WHERE o.player_id=p.twitch_id
);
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

CREATE OR REPLACE FUNCTION collector.game_day(at_time timestamptz)
RETURNS date LANGUAGE sql STABLE STRICT AS $$
  SELECT (at_time AT TIME ZONE 'Europe/Paris')::date
$$;

-- Reclassify openings made under the old 21:00 reset without granting or removing cards.
UPDATE collector.openings SET period=collector.game_day(opened_at)
  WHERE period IS DISTINCT FROM collector.game_day(opened_at);

CREATE OR REPLACE FUNCTION collector.remaining_packs(p_player text, at_time timestamptz)
RETURNS integer LANGUAGE sql STABLE AS $$
  SELECT GREATEST(0, 10-COALESCE(sum(packs),0))::integer FROM collector.openings
    WHERE player_id=p_player AND period=collector.game_day(at_time)
$$;

-- Twitch's purchase time determines the day even if the PC catches up after midnight.
CREATE OR REPLACE FUNCTION collector.open_packs_at(p_event text, p_player text, p_login text, p_requested integer, p_time timestamptz)
RETURNS SETOF collector.draws LANGUAGE plpgsql AS $$
DECLARE
  current_set text;
  usage_day date := collector.game_day(p_time);
  granted integer;
  previous_player text;
  picked collector.cards%ROWTYPE;
  shiny boolean;
BEGIN
  IF p_time IS NULL OR p_event IS NULL OR p_event = '' OR p_player IS NULL OR p_player = '' OR
     p_login IS NULL OR p_login = '' OR p_requested IS NULL OR p_requested NOT BETWEEN 1 AND 10 THEN
    RAISE EXCEPTION 'Invalid opening request';
  END IF;
  INSERT INTO collector.players (twitch_id,login,login_observed_at) VALUES (p_player,lower(p_login),p_time)
    ON CONFLICT (twitch_id) DO NOTHING;
  -- Serialize claims for this Twitch account, including concurrent deliveries of the same event.
  PERFORM 1 FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  SELECT player_id INTO previous_player FROM collector.openings WHERE event_id=p_event;
  IF FOUND THEN
    IF previous_player <> p_player THEN RAISE EXCEPTION 'Conflicting Twitch event'; END IF;
  ELSE
    -- A replay or late purchase bearing a former login must not undo a rename.
    UPDATE collector.players SET login=lower(p_login), login_observed_at=p_time
      WHERE twitch_id=p_player AND login_observed_at<p_time;
    PERFORM 1 FROM collector.season FOR SHARE;
    SELECT s.id INTO STRICT current_set FROM collector.season_history h
      JOIN collector.sets s ON s.id=h.set_id WHERE h.effective_at<=p_time
      ORDER BY h.effective_at DESC LIMIT 1;
    IF EXISTS (SELECT 1 FROM collector.sets WHERE id=current_set AND shared) THEN
      RAISE EXCEPTION 'A shared card pool cannot be the active season';
    END IF;
    granted := LEAST(p_requested, collector.remaining_packs(p_player,p_time));
    INSERT INTO collector.openings (event_id,player_id,set_id,period,packs,opened_at)
      VALUES (p_event,p_player,current_set,usage_day,granted,p_time);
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

CREATE OR REPLACE FUNCTION collector.open_packs(p_event text, p_player text, p_login text, p_requested integer)
RETURNS SETOF collector.draws LANGUAGE sql AS $$
  SELECT * FROM collector.open_packs_at(p_event,p_player,p_login,p_requested,statement_timestamp())
$$;

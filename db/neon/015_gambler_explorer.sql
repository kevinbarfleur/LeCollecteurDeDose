-- Perandus Gambler and Kalguuran Explorer, built on one engine: pools of weighted effects that
-- the admin edits freely. The Gambler's machine is a pool; a rune pack draws from a pool; a
-- recipe spends runes for one effect, which may itself be a draw from a pool (an "event").
-- The content seeded here is a starting point: every prize, rune and recipe can be changed.
-- Spec: docs/ASCENDANCES.md.

INSERT INTO collector.game_settings AS s (key,section,position,label,help,unit,total_group,value,default_value,minimum,maximum)
SELECT key,section,position,label,help,unit,NULL,default_value,default_value,minimum,maximum FROM (VALUES
  ('gambler.stake','gambler',10,'Mise d’une partie','Orbes pour une partie de la machine. Le gain moyen de la table doit rester sous la mise.','orbs',5,1,100),
  ('explorer.pack_cost','explorer',10,'Prix d’un paquet de runes','Orbes pour un paquet. Ces orbes ne font pas baisser la jauge No Balls : c’est voulu.','orbs',5,0,100),
  ('explorer.pack_size','explorer',11,'Runes par paquet','Tirages dans la table « Paquet de runes ».','count',3,1,10)
) AS seed(key,section,position,label,help,unit,default_value,minimum,maximum)
ON CONFLICT (key) DO UPDATE SET section=EXCLUDED.section, position=EXCLUDED.position, label=EXCLUDED.label,
  help=EXCLUDED.help, unit=EXCLUDED.unit, default_value=EXCLUDED.default_value,
  minimum=EXCLUDED.minimum, maximum=EXCLUDED.maximum,
  value=LEAST(GREATEST(s.value,EXCLUDED.minimum),EXCLUDED.maximum);

-- A pool is a weighted table of effects. With a stake, its average gain must stay below it.
CREATE TABLE IF NOT EXISTS collector.effect_pools (
  id text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9_]{1,40}$'),
  position integer NOT NULL DEFAULT 0,
  label text NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
  help text NOT NULL DEFAULT '' CHECK (length(help) <= 240),
  stake_setting text REFERENCES collector.game_settings(key)
);

-- The effects every pool and recipe can use. Adding one means teaching collector.apply_effect.
--   nothing            nothing happens
--   orbs               +amount orbs
--   lose_orbs          -amount orbs (what the player has, at most)
--   booster            opens amount boosters at once (the No Balls penalty applies)
--   card               amount cards drawn like a booster card; params: tier (T0..T3), foil
--   foil_card          a normal card becomes foil (the chosen one, or one at random)
--   duplicate          a card is duplicated, keeping its finish
--   destroy_duplicate  a normal duplicate is destroyed (never the last copy)
--   ward               a card is warded: its next destruction becomes nothing
--   rune               +amount runes; params: rune
--   pool               draws one entry of another pool; params: pool
CREATE TABLE IF NOT EXISTS collector.effect_pool_entries (
  pool_id text NOT NULL REFERENCES collector.effect_pools(id) ON DELETE CASCADE,
  id text NOT NULL CHECK (id ~ '^[a-z][a-z0-9_]{0,40}$'),
  position integer NOT NULL,
  label text NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
  line text NOT NULL DEFAULT '' CHECK (length(line) <= 260),
  weight numeric NOT NULL CHECK (weight BETWEEN 0 AND 1000000),
  effect text NOT NULL CHECK (effect IN ('nothing','orbs','lose_orbs','booster','card','foil_card','duplicate',
    'destroy_duplicate','ward','rune','pool')),
  amount integer NOT NULL DEFAULT 1 CHECK (amount BETWEEN 1 AND 1000),
  params jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(params)='object'),
  -- What the effect is worth in orbs, for the expectation of a staked pool. Orbs count by themselves.
  value_orbs numeric NOT NULL DEFAULT 0 CHECK (value_orbs BETWEEN -1000 AND 1000),
  PRIMARY KEY (pool_id, id)
);

-- A rune is retired (enabled = false), never deleted: players may still hold it.
CREATE TABLE IF NOT EXISTS collector.explorer_runes (
  id text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9_]{0,40}$'),
  position integer NOT NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  help text NOT NULL DEFAULT '' CHECK (length(help) <= 240),
  enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS collector.rune_inventory (
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  rune_id text NOT NULL REFERENCES collector.explorer_runes(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (player_id, rune_id)
);
CREATE TABLE IF NOT EXISTS collector.explorer_recipes (
  id text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9_]{0,40}$'),
  position integer NOT NULL,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  help text NOT NULL DEFAULT '' CHECK (length(help) <= 240),
  line text NOT NULL DEFAULT '' CHECK (length(line) <= 260),
  enabled boolean NOT NULL DEFAULT true,
  effect text NOT NULL CHECK (effect IN ('nothing','orbs','lose_orbs','booster','card','foil_card','duplicate',
    'destroy_duplicate','ward','rune','pool')),
  amount integer NOT NULL DEFAULT 1 CHECK (amount BETWEEN 1 AND 1000),
  params jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(params)='object')
);
CREATE TABLE IF NOT EXISTS collector.explorer_recipe_runes (
  recipe_id text NOT NULL REFERENCES collector.explorer_recipes(id) ON DELETE CASCADE,
  rune_id text NOT NULL REFERENCES collector.explorer_runes(id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (recipe_id, rune_id)
);

-- A ward protects one card (uid and finish) from its next destruction, at the Altar or by an event
-- of the chat. It stays when the player changes ascendancy. It does nothing at the Temple.
CREATE TABLE IF NOT EXISTS collector.card_wards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  set_id text NOT NULL REFERENCES collector.sets(id),
  uid integer NOT NULL REFERENCES collector.cards(uid),
  foil boolean NOT NULL,
  request_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  consumed_at timestamptz,
  consumed_by text
);
CREATE UNIQUE INDEX IF NOT EXISTS card_wards_active ON collector.card_wards(player_id, uid, foil) WHERE consumed_at IS NULL;
ALTER TABLE collector.corruptions ADD COLUMN IF NOT EXISTS ward_id uuid;

-- Every spin, pack and recipe, with what it gave: the request id makes a retry harmless.
CREATE TABLE IF NOT EXISTS collector.ascendancy_actions (
  request_id uuid PRIMARY KEY,
  player_id text NOT NULL REFERENCES collector.players(twitch_id),
  set_id text NOT NULL REFERENCES collector.sets(id),
  kind text NOT NULL CHECK (kind IN ('gamble','rune_pack','craft')),
  cost integer NOT NULL,
  recipe_id text,
  uid integer,
  foil boolean,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp()
);
CREATE INDEX IF NOT EXISTS ascendancy_actions_player ON collector.ascendancy_actions(player_id, created_at DESC);

CREATE TABLE IF NOT EXISTS collector.content_seeds (name text PRIMARY KEY, seeded_at timestamptz NOT NULL DEFAULT statement_timestamp());

-- Starting content, seeded once: the admin's later edits are never overwritten.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM collector.content_seeds WHERE name='gambler_explorer_v1') THEN RETURN; END IF;
  INSERT INTO collector.effect_pools(id,position,label,help,stake_setting) VALUES
    ('gambler',10,'Machine du Perandus Gambler','Une partie tire une ligne de cette table. Le gain moyen doit rester sous la mise.','gambler.stake'),
    ('explorer_pack',20,'Paquet de runes','Chaque rune d’un paquet est tirée dans cette table.',NULL),
    ('explorer_blessing',30,'Événement favorable','Tiré par la recette « Bénédiction de Kalguur » : seulement des issues positives.',NULL),
    ('explorer_chaos',40,'Événement au hasard','Tiré par la recette « Tempête runique » : le meilleur comme le pire.',NULL)
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO collector.explorer_runes(id,position,name,help) VALUES
    ('ward',10,'Rune de garde','Protège.'),
    ('iron',20,'Rune de fer','Commune, sert à tout.'),
    ('mist',30,'Rune de brume','Appelle les événements.'),
    ('echo',40,'Rune d’écho','Rare : sert à dupliquer.'),
    ('fate',50,'Rune du destin','Très rare.')
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO collector.effect_pool_entries(pool_id,id,position,label,line,weight,effect,amount,params,value_orbs) VALUES
    ('gambler','nothing',10,'Rien','La machine tousse, puis se tait.',20,'nothing',1,'{}',0),
    ('gambler','orbs_2',20,'2 orbes','',15,'orbs',2,'{}',0),
    ('gambler','orbs_5',30,'5 orbes : mise rendue','',25,'orbs',5,'{}',0),
    ('gambler','orbs_10',40,'10 orbes','',10,'orbs',10,'{}',0),
    ('gambler','jackpot',50,'Gros lot : 25 orbes','Perandus paie. Pour une fois.',2,'orbs',25,'{}',0),
    ('gambler','booster',60,'Un booster','',8,'booster',1,'{}',3),
    ('gambler','card',70,'Une carte au hasard','',8,'card',1,'{}',2),
    ('gambler','foil',80,'Une de tes cartes devient foil','',5,'foil_card',1,'{}',6),
    ('gambler','lose_orbs',90,'3 orbes perdues en plus','La maison gagne toujours.',4,'lose_orbs',3,'{}',0),
    ('gambler','burn_duplicate',100,'Un doublon détruit','',3,'destroy_duplicate',1,'{}',-2),
    ('explorer_pack','ward',10,'Rune de garde','',30,'rune',1,'{"rune":"ward"}',0),
    ('explorer_pack','iron',20,'Rune de fer','',30,'rune',1,'{"rune":"iron"}',0),
    ('explorer_pack','mist',30,'Rune de brume','',25,'rune',1,'{"rune":"mist"}',0),
    ('explorer_pack','echo',40,'Rune d’écho','',10,'rune',1,'{"rune":"echo"}',0),
    ('explorer_pack','fate',50,'Rune du destin','',5,'rune',1,'{"rune":"fate"}',0),
    ('explorer_blessing','orbs',10,'5 orbes','',35,'orbs',5,'{}',0),
    ('explorer_blessing','booster',20,'Un booster','',30,'booster',1,'{}',3),
    ('explorer_blessing','card',30,'Une carte T1 ou mieux','',20,'card',1,'{"tier":"T1"}',4),
    ('explorer_blessing','foil',40,'Une carte devient foil','',15,'foil_card',1,'{}',6),
    ('explorer_chaos','orbs',10,'10 orbes','',20,'orbs',10,'{}',0),
    ('explorer_chaos','booster',20,'Deux boosters','',15,'booster',2,'{}',6),
    ('explorer_chaos','foil',30,'Une carte devient foil','',15,'foil_card',1,'{}',6),
    ('explorer_chaos','duplicate',40,'Une carte dupliquée','',10,'duplicate',1,'{}',5),
    ('explorer_chaos','lose_orbs',50,'5 orbes perdues','',20,'lose_orbs',5,'{}',0),
    ('explorer_chaos','burn_duplicate',60,'Un doublon détruit','',20,'destroy_duplicate',1,'{}',-2)
  ON CONFLICT DO NOTHING;
  INSERT INTO collector.explorer_recipes(id,position,name,help,line,effect,amount,params) VALUES
    ('ward',10,'Sceau de garde','La carte choisie survit à sa prochaine destruction.','Les runes s’allument : la carte est gardée.','ward',1,'{}'),
    ('echo',20,'Écho runique','Duplique la carte choisie, avec sa finition.','La rune résonne, et la carte se dédouble.','duplicate',1,'{}'),
    ('blessing',30,'Bénédiction de Kalguur','Un événement favorable garanti.','','pool',1,'{"pool":"explorer_blessing"}'),
    ('storm',40,'Tempête runique','Un événement au hasard, le meilleur comme le pire.','','pool',1,'{"pool":"explorer_chaos"}')
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO collector.explorer_recipe_runes(recipe_id,rune_id,quantity) VALUES
    ('ward','ward',2),('ward','iron',1),
    ('echo','echo',3),('echo','fate',1),
    ('blessing','mist',2),('blessing','fate',1),
    ('storm','mist',2)
  ON CONFLICT DO NOTHING;
  INSERT INTO collector.ascendancy_lines(kind,line) VALUES
    ('explorer_ward','Les runes de garde s’embrasent : la carte de @{username} tient bon.'),
    ('explorer_ward','Le sceau kalguuran se referme sur la carte de @{username}. Rien ne passe.'),
    ('explorer_ward','Une rune se brise à la place de la carte de @{username}.')
  ON CONFLICT DO NOTHING;
  INSERT INTO collector.content_seeds(name) VALUES ('gambler_explorer_v1');
END;
$$;

-- What an effect is worth, in orbs, for the expectation of a pool.
CREATE OR REPLACE FUNCTION collector.effect_value(p_effect text, p_amount integer, p_value numeric)
RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_effect WHEN 'nothing' THEN 0 WHEN 'orbs' THEN p_amount WHEN 'lose_orbs' THEN -p_amount ELSE p_value END
$$;

CREATE OR REPLACE FUNCTION collector.pool_expectation(p_pool text)
RETURNS numeric LANGUAGE sql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT CASE WHEN sum(weight)>0 THEN round(sum(weight*collector.effect_value(effect,amount,value_orbs))/sum(weight),2) END
  FROM collector.effect_pool_entries WHERE pool_id=p_pool AND weight>0
$$;

-- Why an effect cannot be used as written (NULL if it can).
CREATE OR REPLACE FUNCTION collector.effect_problem(p_effect text, p_amount integer, p_params jsonb)
RETURNS text LANGUAGE plpgsql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  IF p_effect IS NULL OR p_effect NOT IN ('nothing','orbs','lose_orbs','booster','card','foil_card','duplicate',
      'destroy_duplicate','ward','rune','pool') THEN RETURN 'unknown effect'; END IF;
  IF p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 1000 THEN RETURN 'amount out of bounds'; END IF;
  IF p_params IS NULL OR jsonb_typeof(p_params)<>'object' THEN RETURN 'params must be an object'; END IF;
  IF p_effect='booster' AND p_amount > 10 THEN RETURN 'at most 10 boosters'; END IF;
  IF p_effect='card' THEN
    IF p_amount > 10 THEN RETURN 'at most 10 cards'; END IF;
    IF p_params ? 'tier' AND (jsonb_typeof(p_params->'tier')<>'string' OR p_params->>'tier' NOT IN ('T0','T1','T2','T3')) THEN
      RETURN 'tier must be T0, T1, T2 or T3'; END IF;
    IF p_params ? 'foil' AND jsonb_typeof(p_params->'foil')<>'boolean' THEN RETURN 'foil must be true or false'; END IF;
  END IF;
  IF p_effect IN ('foil_card','duplicate','destroy_duplicate','ward') AND p_amount<>1 THEN RETURN 'amount must be 1'; END IF;
  IF p_effect='rune' AND NOT EXISTS (SELECT 1 FROM collector.explorer_runes WHERE id=p_params->>'rune' AND enabled) THEN
    RETURN 'unknown rune'; END IF;
  IF p_effect='pool' AND NOT EXISTS (SELECT 1 FROM collector.effect_pools WHERE id=p_params->>'pool') THEN
    RETURN 'unknown pool'; END IF;
  RETURN NULL;
END;
$$;

-- One weighted draw in a pool (NULL when nothing can come out).
CREATE OR REPLACE FUNCTION collector.draw_pool_entry(p_pool text)
RETURNS jsonb LANGUAGE sql VOLATILE SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT jsonb_build_object('id',id,'label',label,'line',line,'effect',effect,'amount',amount,'params',params)
  FROM collector.effect_pool_entries WHERE pool_id=p_pool AND weight>0
  ORDER BY -ln(1-random())/weight, position LIMIT 1
$$;

-- Applies one effect to a player. p_entry: {id,label,line,effect,amount,params}. A card effect uses
-- the chosen card (p_uid, p_foil) or, without one, a card drawn among those the player owns.
-- The caller holds the player lock and records the action.
CREATE OR REPLACE FUNCTION collector.apply_effect(p_player text, p_request uuid, p_entry jsonb,
  p_uid integer, p_foil boolean, p_depth integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  kind text := p_entry->>'effect';
  amount integer := COALESCE((p_entry->>'amount')::integer, 1);
  params jsonb := COALESCE(p_entry->'params', '{}'::jsonb);
  current_set text := (SELECT active_set FROM collector.season WHERE singleton);
  result jsonb := jsonb_build_object('id', p_entry->>'id', 'label', p_entry->>'label',
    'line', COALESCE(p_entry->>'line',''), 'effect', p_entry->>'effect', 'amount', amount);
  target_uid integer := p_uid;
  target_foil boolean := p_foil;
  coins integer;
  taken integer;
  picked integer;
  shiny boolean;
  cards jsonb := '[]';
  player_login text;
  ward uuid;
  outcome record;
  drawn jsonb;
BEGIN
  IF collector.effect_problem(kind, amount, params) IS NOT NULL THEN
    RAISE EXCEPTION 'Invalid effect: %', collector.effect_problem(kind, amount, params) USING ERRCODE='22023';
  END IF;
  IF kind='nothing' THEN RETURN result; END IF;
  IF kind='orbs' THEN
    UPDATE collector.players SET vaal_orbs=vaal_orbs+amount WHERE twitch_id=p_player;
    RETURN result || jsonb_build_object('orbs', amount);
  END IF;
  IF kind='lose_orbs' THEN
    SELECT vaal_orbs INTO coins FROM collector.players WHERE twitch_id=p_player;
    taken := LEAST(coins, amount);
    UPDATE collector.players SET vaal_orbs=vaal_orbs-taken WHERE twitch_id=p_player;
    RETURN result || jsonb_build_object('orbs', -taken);
  END IF;
  IF kind='rune' THEN
    INSERT INTO collector.rune_inventory(player_id,rune_id,quantity) VALUES (p_player, params->>'rune', amount)
      ON CONFLICT (player_id,rune_id) DO UPDATE SET quantity=collector.rune_inventory.quantity+amount;
    RETURN result || jsonb_build_object('rune', params->>'rune');
  END IF;
  IF kind='booster' THEN
    -- The boosters come on top of the daily quota: the bonus makes room, the opening uses it.
    SELECT login INTO player_login FROM collector.players WHERE twitch_id=p_player;
    INSERT INTO collector.admin_quota_bonus(player_id,period,boosters)
      VALUES (p_player, collector.game_day(statement_timestamp()), amount)
      ON CONFLICT (player_id,period) DO UPDATE SET boosters=collector.admin_quota_bonus.boosters+amount;
    SELECT COALESCE(jsonb_agg(jsonb_build_object('uid',d.uid,'foil',d.foil) ORDER BY d.pack,d.slot),'[]') INTO cards
      FROM collector.open_packs_at('ascendancy:' || p_request || ':' || p_depth || ':' || substr(md5(random()::text),1,8),
        p_player, player_login, amount, statement_timestamp()) d;
    RETURN result || jsonb_build_object('cards', cards);
  END IF;
  IF kind='card' THEN
    FOR i IN 1..amount LOOP
      SELECT c.uid INTO picked FROM collector.cards c JOIN collector.sets s ON s.id=c.set_id
        WHERE c.enabled AND (c.set_id=current_set OR s.shared)
          AND (NOT params ? 'tier' OR c.tier=params->>'tier')
        ORDER BY -ln(1-random())/c.weight LIMIT 1;
      EXIT WHEN picked IS NULL;
      shiny := COALESCE((params->>'foil')::boolean, false);
      INSERT INTO collector.inventory(player_id,uid,foil,quantity) VALUES (p_player,picked,shiny,1)
        ON CONFLICT (player_id,uid,foil) DO UPDATE SET quantity=collector.inventory.quantity+1;
      cards := cards || jsonb_build_object('uid',picked,'foil',shiny);
    END LOOP;
    RETURN result || jsonb_build_object('cards', cards);
  END IF;
  IF kind='pool' THEN
    IF p_depth >= 3 THEN RAISE EXCEPTION 'Pools nest too deep' USING ERRCODE='22023'; END IF;
    drawn := collector.draw_pool_entry(params->>'pool');
    IF drawn IS NULL THEN RETURN result; END IF;
    RETURN result || jsonb_build_object('then', collector.apply_effect(p_player, p_request, drawn, p_uid, p_foil, p_depth+1));
  END IF;

  -- Card effects: foil_card, duplicate, destroy_duplicate, ward.
  IF target_uid IS NOT NULL AND kind<>'destroy_duplicate' THEN
    IF target_foil IS NULL OR NOT EXISTS (SELECT 1 FROM collector.inventory i JOIN collector.cards c USING (uid)
        JOIN collector.sets s ON s.id=c.set_id
        WHERE i.player_id=p_player AND i.uid=target_uid AND i.foil=target_foil AND i.quantity>0
          AND (c.set_id=current_set OR s.shared)) THEN
      RAISE EXCEPTION 'Card unavailable' USING ERRCODE='P0002';
    END IF;
    IF kind='foil_card' AND target_foil THEN RAISE EXCEPTION 'The card is already foil' USING ERRCODE='P0001'; END IF;
    IF kind='ward' AND EXISTS (SELECT 1 FROM collector.card_wards WHERE player_id=p_player AND uid=target_uid
        AND foil=target_foil AND consumed_at IS NULL) THEN
      RAISE EXCEPTION 'The card is already warded' USING ERRCODE='P0001';
    END IF;
  ELSE
    SELECT i.uid, i.foil INTO target_uid, target_foil FROM collector.inventory i JOIN collector.cards c USING (uid)
      JOIN collector.sets s ON s.id=c.set_id
      WHERE i.player_id=p_player AND i.quantity>0 AND (c.set_id=current_set OR s.shared)
        AND (kind<>'foil_card' OR NOT i.foil)
        AND (kind<>'destroy_duplicate' OR (NOT i.foil AND i.quantity>1))
        AND (kind<>'ward' OR NOT EXISTS (SELECT 1 FROM collector.card_wards w WHERE w.player_id=p_player
          AND w.uid=i.uid AND w.foil=i.foil AND w.consumed_at IS NULL))
      ORDER BY random() LIMIT 1;
    -- No card fits: the effect misses, and says so.
    IF target_uid IS NULL THEN RETURN result || jsonb_build_object('missed', true); END IF;
  END IF;
  IF kind='ward' THEN
    INSERT INTO collector.card_wards(player_id,set_id,uid,foil,request_id)
      VALUES (p_player,current_set,target_uid,target_foil,p_request) RETURNING id INTO ward;
    RETURN result || jsonb_build_object('uid',target_uid,'foil',target_foil,'ward',ward);
  END IF;
  SELECT * INTO outcome FROM collector.apply_outcome(p_player, target_uid, target_foil,
    CASE kind WHEN 'foil_card' THEN 'foil' WHEN 'duplicate' THEN 'duplicate' ELSE 'destroyed' END, current_set);
  RETURN result || jsonb_build_object('uid',target_uid,'foil',target_foil,'outcome',outcome.applied_outcome);
END;
$$;

-- Consumes the ward of a card facing a threat, and returns the line to say (NULL if none).
-- p_foil NULL: a ward on either finish of the card. Used by the Altar and by the chat events.
CREATE OR REPLACE FUNCTION collector.ward_absorb(p_player text, p_uid integer, p_foil boolean, p_threat text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  ward uuid;
BEGIN
  SELECT id INTO ward FROM collector.card_wards WHERE player_id=p_player AND uid=p_uid
    AND (p_foil IS NULL OR foil=p_foil) AND consumed_at IS NULL ORDER BY foil DESC LIMIT 1 FOR UPDATE;
  IF ward IS NULL THEN RETURN NULL; END IF;
  UPDATE collector.card_wards SET consumed_at=statement_timestamp(), consumed_by=left(p_threat,120) WHERE id=ward;
  RETURN (SELECT line FROM collector.ascendancy_lines WHERE kind='explorer_ward' ORDER BY random() LIMIT 1);
END;
$$;

-- The solo Altar, now with the Explorer's wards: a warded card that would be destroyed is kept,
-- before the Karui shield is even asked. With no ward, the corruption is exactly as before.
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
  ward uuid;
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
  IF rolled='destroyed' THEN
    SELECT id INTO ward FROM collector.card_wards WHERE player_id=p_player AND uid=p_uid AND foil=p_foil AND consumed_at IS NULL;
    IF ward IS NOT NULL THEN
      UPDATE collector.card_wards SET consumed_at=statement_timestamp(), consumed_by='altar:' || p_request WHERE id=ward;
      blocked := rolled;
      result := 'nothing';
    END IF;
  END IF;
  IF blocked IS NULL AND rolled IN ('destroyed','lose_foil') AND collector.karui_absorb(p_player, 'altar:' || p_request) IS NOT NULL THEN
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
  INSERT INTO collector.corruptions(player_id,request_id,set_id,uid,foil,outcome,result_uid,no_balls_before,no_balls_after,blocked_outcome,reprieve_id,ward_id)
    VALUES(p_player,p_request,current_set,p_uid,p_foil,result,replacement,gauge.before_points,gauge.after_points,blocked,reprieve,ward)
    RETURNING * INTO record;
  RETURN record;
END;
$$;

-- Starts an action of an ascendancy: locks the player, replays a known request, checks the
-- ascendancy. Returns the recorded result of a replay, or NULL for a new action.
CREATE OR REPLACE FUNCTION collector.begin_ascendancy_action(p_player text, p_request uuid, p_kind text, p_ascendancy text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  done collector.ascendancy_actions%ROWTYPE;
BEGIN
  IF p_player IS NULL OR p_request IS NULL THEN RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM collector.players WHERE twitch_id=p_player FOR NO KEY UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wrong ascendancy' USING ERRCODE='P0002'; END IF;
  SELECT * INTO done FROM collector.ascendancy_actions WHERE request_id=p_request;
  IF FOUND THEN
    IF (done.player_id, done.kind) IS DISTINCT FROM (p_player, p_kind) THEN
      RAISE EXCEPTION 'Conflicting action request' USING ERRCODE='22023';
    END IF;
    RETURN done.result;
  END IF;
  IF collector.current_ascendancy(p_player) IS DISTINCT FROM p_ascendancy THEN
    RAISE EXCEPTION 'Wrong ascendancy' USING ERRCODE='P0002';
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION collector.pay_orbs(p_player text, p_price integer)
RETURNS void LANGUAGE plpgsql VOLATILE SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  UPDATE collector.players SET vaal_orbs=vaal_orbs-p_price WHERE twitch_id=p_player AND vaal_orbs>=p_price;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not enough Vaal Orbs' USING ERRCODE='P0001'; END IF;
END;
$$;

-- Perandus Gambler: one spin of the machine.
CREATE OR REPLACE FUNCTION collector.gambler_spin(p_player text, p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  replay jsonb := collector.begin_ascendancy_action(p_player, p_request, 'gamble', 'perandus_gambler');
  stake integer := collector.setting('gambler.stake');
  entry jsonb;
  output jsonb;
BEGIN
  IF replay IS NOT NULL THEN RETURN replay; END IF;
  entry := collector.draw_pool_entry('gambler');
  IF entry IS NULL THEN RAISE EXCEPTION 'The machine is empty' USING ERRCODE='P0001'; END IF;
  PERFORM collector.pay_orbs(p_player, stake);
  output := jsonb_build_object('stake', stake, 'prize', collector.apply_effect(p_player, p_request, entry, NULL, NULL));
  output := output || jsonb_build_object('orbs', (SELECT vaal_orbs FROM collector.players WHERE twitch_id=p_player));
  INSERT INTO collector.ascendancy_actions(request_id,player_id,set_id,kind,cost,result)
    SELECT p_request, p_player, active_set, 'gamble', stake, output FROM collector.season WHERE singleton;
  RETURN output;
END;
$$;

-- Kalguuran Explorer: a pack of runes, each drawn from the pack's pool.
CREATE OR REPLACE FUNCTION collector.explorer_buy_pack(p_player text, p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  replay jsonb := collector.begin_ascendancy_action(p_player, p_request, 'rune_pack', 'kalguuran_explorer');
  price integer := collector.setting('explorer.pack_cost');
  size integer := collector.setting('explorer.pack_size');
  entry jsonb;
  items jsonb := '[]';
  output jsonb;
BEGIN
  IF replay IS NOT NULL THEN RETURN replay; END IF;
  IF NOT EXISTS (SELECT 1 FROM collector.effect_pool_entries WHERE pool_id='explorer_pack' AND weight>0) THEN
    RAISE EXCEPTION 'The pack is empty' USING ERRCODE='P0001';
  END IF;
  PERFORM collector.pay_orbs(p_player, price);
  FOR i IN 1..size LOOP
    entry := collector.draw_pool_entry('explorer_pack');
    items := items || collector.apply_effect(p_player, p_request, entry, NULL, NULL, 0);
  END LOOP;
  output := jsonb_build_object('cost', price, 'items', items,
    'orbs', (SELECT vaal_orbs FROM collector.players WHERE twitch_id=p_player));
  INSERT INTO collector.ascendancy_actions(request_id,player_id,set_id,kind,cost,result)
    SELECT p_request, p_player, active_set, 'rune_pack', price, output FROM collector.season WHERE singleton;
  RETURN output;
END;
$$;

-- Kalguuran Explorer: spends the runes of a recipe for its effect. A ward, a duplicate or a new
-- foil needs the chosen card; an event may use it if what it draws acts on a card.
CREATE OR REPLACE FUNCTION collector.explorer_craft(p_player text, p_request uuid, p_recipe text, p_uid integer, p_foil boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  replay jsonb := collector.begin_ascendancy_action(p_player, p_request, 'craft', 'kalguuran_explorer');
  recipe collector.explorer_recipes%ROWTYPE;
  cost record;
  output jsonb;
BEGIN
  IF replay IS NOT NULL THEN RETURN replay; END IF;
  SELECT * INTO recipe FROM collector.explorer_recipes WHERE id=p_recipe AND enabled;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown recipe' USING ERRCODE='P0002'; END IF;
  IF recipe.effect IN ('foil_card','duplicate','ward') AND (p_uid IS NULL OR p_foil IS NULL) THEN
    RAISE EXCEPTION 'The recipe needs a card' USING ERRCODE='22023';
  END IF;
  FOR cost IN SELECT r.rune_id, r.quantity, COALESCE(i.quantity,0) AS held FROM collector.explorer_recipe_runes r
      LEFT JOIN collector.rune_inventory i ON i.player_id=p_player AND i.rune_id=r.rune_id
      WHERE r.recipe_id=p_recipe ORDER BY r.rune_id LOOP
    IF cost.held < cost.quantity THEN RAISE EXCEPTION 'Not enough runes' USING ERRCODE='P0001'; END IF;
    DELETE FROM collector.rune_inventory WHERE player_id=p_player AND rune_id=cost.rune_id AND quantity=cost.quantity;
    UPDATE collector.rune_inventory SET quantity=quantity-cost.quantity
      WHERE player_id=p_player AND rune_id=cost.rune_id AND quantity>cost.quantity;
  END LOOP;
  output := jsonb_build_object('recipe', recipe.id, 'effect', collector.apply_effect(p_player, p_request,
    jsonb_build_object('id',recipe.id,'label',recipe.name,'line',recipe.line,'effect',recipe.effect,
      'amount',recipe.amount,'params',recipe.params), p_uid, p_foil));
  output := output || jsonb_build_object('orbs', (SELECT vaal_orbs FROM collector.players WHERE twitch_id=p_player));
  INSERT INTO collector.ascendancy_actions(request_id,player_id,set_id,kind,cost,recipe_id,uid,foil,result)
    SELECT p_request, p_player, active_set, 'craft', 0, recipe.id, p_uid, p_foil, output FROM collector.season WHERE singleton;
  RETURN output;
END;
$$;

-- What a player sees of a pool: each line and its chance, never the admin's estimates.
CREATE OR REPLACE FUNCTION collector.pool_odds(p_pool text)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id',id,'label',label,'effect',effect,'amount',amount,'params',params,
    'chance', round(100*weight/total,2)) ORDER BY position), '[]')
  FROM (SELECT e.*, sum(e.weight) OVER () AS total FROM collector.effect_pool_entries e
    WHERE e.pool_id=p_pool AND e.weight>0) e
$$;

CREATE OR REPLACE FUNCTION collector.gambler_state(p_player text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT jsonb_build_object(
    'current', collector.current_ascendancy(p_player)='perandus_gambler',
    'stake', collector.setting('gambler.stake'),
    'prizes', collector.pool_odds('gambler'),
    'orbs', (SELECT vaal_orbs FROM collector.players WHERE twitch_id=p_player),
    'history', COALESCE((SELECT jsonb_agg(jsonb_build_object('requestId',request_id,'result',result,'createdAt',created_at) ORDER BY created_at DESC)
      FROM (SELECT * FROM collector.ascendancy_actions WHERE player_id=p_player AND kind='gamble' ORDER BY created_at DESC LIMIT 10) a),'[]'))
$$;

CREATE OR REPLACE FUNCTION collector.explorer_state(p_player text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT jsonb_build_object(
    'current', collector.current_ascendancy(p_player)='kalguuran_explorer',
    'packCost', collector.setting('explorer.pack_cost'),
    'packSize', collector.setting('explorer.pack_size'),
    'packOdds', collector.pool_odds('explorer_pack'),
    'runes', COALESCE((SELECT jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'help',r.help,'enabled',r.enabled,
        'quantity',COALESCE(i.quantity,0)) ORDER BY r.position)
      FROM collector.explorer_runes r LEFT JOIN collector.rune_inventory i ON i.rune_id=r.id AND i.player_id=p_player
      WHERE r.enabled OR i.quantity>0),'[]'),
    'recipes', COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'help',x.help,'effect',x.effect,
        'amount',x.amount,'params',x.params,'needsCard',x.effect IN ('foil_card','duplicate','ward'),
        'odds', CASE WHEN x.effect='pool' THEN collector.pool_odds(x.params->>'pool') END,
        'runes', COALESCE((SELECT jsonb_agg(jsonb_build_object('rune',c.rune_id,'quantity',c.quantity) ORDER BY c.rune_id)
          FROM collector.explorer_recipe_runes c WHERE c.recipe_id=x.id),'[]'),
        'craftable', NOT EXISTS (SELECT 1 FROM collector.explorer_recipe_runes c
          LEFT JOIN collector.rune_inventory i ON i.player_id=p_player AND i.rune_id=c.rune_id
          WHERE c.recipe_id=x.id AND COALESCE(i.quantity,0) < c.quantity)) ORDER BY x.position)
      FROM collector.explorer_recipes x WHERE x.enabled),'[]'),
    'wards', COALESCE((SELECT jsonb_agg(jsonb_build_object('uid',uid,'foil',foil,'createdAt',created_at) ORDER BY created_at)
      FROM collector.card_wards WHERE player_id=p_player AND consumed_at IS NULL),'[]'),
    'orbs', (SELECT vaal_orbs FROM collector.players WHERE twitch_id=p_player),
    'history', COALESCE((SELECT jsonb_agg(jsonb_build_object('requestId',request_id,'kind',kind,'result',result,'createdAt',created_at) ORDER BY created_at DESC)
      FROM (SELECT * FROM collector.ascendancy_actions WHERE player_id=p_player AND kind IN ('rune_pack','craft') ORDER BY created_at DESC LIMIT 10) a),'[]'))
$$;

-- Everything the admin edits: pools with their entries and expectation, runes, recipes.
CREATE OR REPLACE FUNCTION collector.admin_ascendancy_content()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  SELECT jsonb_build_object(
    'pools', COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'label',p.label,'help',p.help,
        'stakeSetting',p.stake_setting,'stake',CASE WHEN p.stake_setting IS NOT NULL THEN collector.setting(p.stake_setting) END,
        'expectation',collector.pool_expectation(p.id),
        'entries',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',e.id,'label',e.label,'line',e.line,'weight',e.weight,
            'effect',e.effect,'amount',e.amount,'params',e.params,'valueOrbs',e.value_orbs) ORDER BY e.position)
          FROM collector.effect_pool_entries e WHERE e.pool_id=p.id),'[]')) ORDER BY p.position, p.id)
      FROM collector.effect_pools p),'[]'),
    'runes', COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'help',help,'enabled',enabled) ORDER BY position)
      FROM collector.explorer_runes),'[]'),
    'recipes', COALESCE((SELECT jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'help',x.help,'line',x.line,
        'enabled',x.enabled,'effect',x.effect,'amount',x.amount,'params',x.params,
        'runes',COALESCE((SELECT jsonb_object_agg(c.rune_id,c.quantity) FROM collector.explorer_recipe_runes c WHERE c.recipe_id=x.id),'{}'))
        ORDER BY x.position)
      FROM collector.explorer_recipes x),'[]'))
$$;

-- Shared by the admin editors: replays a known request, or returns NULL for a new one.
CREATE OR REPLACE FUNCTION collector.begin_admin_request(p_actor text, p_request uuid, p_action text, p_body jsonb)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  prior collector.admin_audit%ROWTYPE;
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' OR p_request IS NULL THEN
    RAISE EXCEPTION 'Invalid admin request' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('collector:season-admin'));
  SELECT * INTO prior FROM collector.admin_audit WHERE request_id=p_request;
  IF FOUND THEN
    IF (prior.actor,prior.action,prior.payload) IS DISTINCT FROM (p_actor,p_action,p_body) THEN
      RAISE EXCEPTION 'Conflicting admin request' USING ERRCODE='22023';
    END IF;
    RETURN prior.result;
  END IF;
  RETURN NULL;
END;
$$;

-- A pool may draw from another, never from itself, even through others.
CREATE OR REPLACE FUNCTION collector.check_pool_graph()
RETURNS void LANGUAGE plpgsql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  IF EXISTS (
    WITH RECURSIVE reach(origin, pool, depth) AS (
      SELECT pool_id, params->>'pool', 1 FROM collector.effect_pool_entries WHERE effect='pool'
      UNION ALL
      SELECT r.origin, e.params->>'pool', r.depth+1 FROM reach r
        JOIN collector.effect_pool_entries e ON e.pool_id=r.pool AND e.effect='pool' WHERE r.depth < 10
    ) SELECT 1 FROM reach WHERE origin=pool OR depth > 2) THEN
    RAISE EXCEPTION 'A pool cannot draw from itself, nor nest more than 3 levels' USING ERRCODE='22023';
  END IF;
END;
$$;

-- Replaces the entries of one pool. p_entries: [{id,label,line,weight,effect,amount,params,valueOrbs}]
CREATE OR REPLACE FUNCTION collector.admin_set_effect_pool(p_actor text, p_request uuid, p_pool text, p_entries jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  body jsonb := jsonb_build_object('pool',p_pool,'entries',p_entries);
  replay jsonb := collector.begin_admin_request(p_actor, p_request, 'effect_pool', body);
  pool collector.effect_pools%ROWTYPE;
  item jsonb;
  line_no integer := 0;
  problem text;
  expectation numeric;
  output jsonb;
BEGIN
  IF replay IS NOT NULL THEN RETURN replay; END IF;
  SELECT * INTO pool FROM collector.effect_pools WHERE id=p_pool FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown pool' USING ERRCODE='22023'; END IF;
  IF jsonb_typeof(p_entries) IS DISTINCT FROM 'array' OR jsonb_array_length(p_entries) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'A pool needs 1 to 60 lines' USING ERRCODE='22023';
  END IF;
  DELETE FROM collector.effect_pool_entries WHERE pool_id=p_pool;
  FOR item IN SELECT value FROM jsonb_array_elements(p_entries) LOOP
    line_no := line_no + 10;
    IF jsonb_typeof(item)<>'object' OR jsonb_typeof(item->'weight')<>'number' OR jsonb_typeof(item->'amount')<>'number'
        OR (item ? 'valueOrbs' AND jsonb_typeof(item->'valueOrbs')<>'number') THEN
      RAISE EXCEPTION 'Invalid line %', line_no/10 USING ERRCODE='22023';
    END IF;
    problem := collector.effect_problem(item->>'effect', (item->>'amount')::numeric::integer, COALESCE(item->'params','{}'));
    IF problem IS NOT NULL THEN RAISE EXCEPTION 'Line %: %', line_no/10, problem USING ERRCODE='22023'; END IF;
    IF item->>'effect'='pool' AND item->'params'->>'pool'=p_pool THEN
      RAISE EXCEPTION 'A pool cannot draw from itself, nor nest more than 3 levels' USING ERRCODE='22023';
    END IF;
    BEGIN
      INSERT INTO collector.effect_pool_entries(pool_id,id,position,label,line,weight,effect,amount,params,value_orbs)
        VALUES (p_pool, item->>'id', line_no, item->>'label', COALESCE(item->>'line',''), (item->>'weight')::numeric,
          item->>'effect', (item->>'amount')::numeric::integer, COALESCE(item->'params','{}'),
          COALESCE((item->>'valueOrbs')::numeric,0));
    EXCEPTION WHEN unique_violation OR check_violation OR not_null_violation THEN
      RAISE EXCEPTION 'Invalid line %', line_no/10 USING ERRCODE='22023';
    END;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM collector.effect_pool_entries WHERE pool_id=p_pool AND weight>0) THEN
    RAISE EXCEPTION 'A pool needs a line with a weight' USING ERRCODE='22023';
  END IF;
  PERFORM collector.check_pool_graph();
  expectation := collector.pool_expectation(p_pool);
  IF pool.stake_setting IS NOT NULL AND expectation >= collector.setting(pool.stake_setting) THEN
    RAISE EXCEPTION 'The average gain must stay below the stake' USING ERRCODE='22023';
  END IF;
  output := jsonb_build_object('pool',p_pool,'lines',jsonb_array_length(p_entries),'expectation',expectation);
  INSERT INTO collector.admin_audit(request_id,actor,action,payload,result) VALUES (p_request,p_actor,'effect_pool',body,output);
  RETURN output;
END;
$$;

-- Replaces the Explorer's runes and recipes. A rune left out is retired, never deleted.
-- p_runes: [{id,name,help,enabled}]; p_recipes: [{id,name,help,line,enabled,effect,amount,params,runes:{rune:qty}}]
CREATE OR REPLACE FUNCTION collector.admin_set_explorer_content(p_actor text, p_request uuid, p_runes jsonb, p_recipes jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  body jsonb := jsonb_build_object('runes',p_runes,'recipes',p_recipes);
  replay jsonb := collector.begin_admin_request(p_actor, p_request, 'explorer_content', body);
  item jsonb;
  cost record;
  line_no integer := 0;
  problem text;
  output jsonb;
BEGIN
  IF replay IS NOT NULL THEN RETURN replay; END IF;
  IF jsonb_typeof(p_runes) IS DISTINCT FROM 'array' OR jsonb_array_length(p_runes) NOT BETWEEN 1 AND 40
      OR jsonb_typeof(p_recipes) IS DISTINCT FROM 'array' OR jsonb_array_length(p_recipes) > 40 THEN
    RAISE EXCEPTION 'Invalid Explorer content' USING ERRCODE='22023';
  END IF;
  UPDATE collector.explorer_runes SET enabled=false;
  FOR item IN SELECT value FROM jsonb_array_elements(p_runes) LOOP
    line_no := line_no + 10;
    BEGIN
      INSERT INTO collector.explorer_runes(id,position,name,help,enabled)
        VALUES (item->>'id', line_no, item->>'name', COALESCE(item->>'help',''), COALESCE((item->>'enabled')::boolean,true))
        ON CONFLICT (id) DO UPDATE SET position=EXCLUDED.position, name=EXCLUDED.name, help=EXCLUDED.help, enabled=EXCLUDED.enabled;
    EXCEPTION WHEN check_violation OR not_null_violation OR invalid_text_representation OR cardinality_violation THEN
      RAISE EXCEPTION 'Invalid rune %', line_no/10 USING ERRCODE='22023';
    END;
  END LOOP;
  DELETE FROM collector.explorer_recipes;
  line_no := 0;
  FOR item IN SELECT value FROM jsonb_array_elements(p_recipes) LOOP
    line_no := line_no + 10;
    IF jsonb_typeof(item)<>'object' OR jsonb_typeof(item->'amount')<>'number'
        OR jsonb_typeof(item->'runes') IS DISTINCT FROM 'object' OR item->'runes'='{}'::jsonb THEN
      RAISE EXCEPTION 'Invalid recipe %', line_no/10 USING ERRCODE='22023';
    END IF;
    problem := collector.effect_problem(item->>'effect', (item->>'amount')::numeric::integer, COALESCE(item->'params','{}'));
    IF problem IS NOT NULL THEN RAISE EXCEPTION 'Recipe %: %', line_no/10, problem USING ERRCODE='22023'; END IF;
    BEGIN
      INSERT INTO collector.explorer_recipes(id,position,name,help,line,enabled,effect,amount,params)
        VALUES (item->>'id', line_no, item->>'name', COALESCE(item->>'help',''), COALESCE(item->>'line',''),
          COALESCE((item->>'enabled')::boolean,true), item->>'effect', (item->>'amount')::numeric::integer, COALESCE(item->'params','{}'));
    EXCEPTION WHEN unique_violation OR check_violation OR not_null_violation OR invalid_text_representation THEN
      RAISE EXCEPTION 'Invalid recipe %', line_no/10 USING ERRCODE='22023';
    END;
    FOR cost IN SELECT key, value FROM jsonb_each(item->'runes') LOOP
      IF jsonb_typeof(cost.value)<>'number' OR NOT EXISTS (SELECT 1 FROM collector.explorer_runes WHERE id=cost.key AND enabled) THEN
        RAISE EXCEPTION 'Recipe %: unknown rune %', line_no/10, cost.key USING ERRCODE='22023';
      END IF;
      BEGIN
        INSERT INTO collector.explorer_recipe_runes(recipe_id,rune_id,quantity) VALUES (item->>'id', cost.key, (cost.value)::text::numeric::integer);
      EXCEPTION WHEN check_violation THEN
        RAISE EXCEPTION 'Recipe %: 1 to 99 runes', line_no/10 USING ERRCODE='22023';
      END;
    END LOOP;
  END LOOP;
  -- A retired rune can no longer come out of a pool.
  IF EXISTS (SELECT 1 FROM collector.effect_pool_entries e WHERE e.effect='rune'
      AND collector.effect_problem(e.effect, e.amount, e.params) IS NOT NULL) THEN
    RAISE EXCEPTION 'A pool still gives a retired rune' USING ERRCODE='22023';
  END IF;
  output := jsonb_build_object('runes',jsonb_array_length(p_runes),'recipes',jsonb_array_length(p_recipes));
  INSERT INTO collector.admin_audit(request_id,actor,action,payload,result) VALUES (p_request,p_actor,'explorer_content',body,output);
  RETURN output;
END;
$$;

-- Lowering a stake below the machine's average gain is refused, like a table that pays too much.
CREATE OR REPLACE FUNCTION collector.check_pool_stakes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM collector.effect_pools p WHERE p.stake_setting=NEW.key
      AND collector.pool_expectation(p.id) >= NEW.value) THEN
    RAISE EXCEPTION 'The average gain must stay below the stake' USING ERRCODE='22023';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS game_settings_pool_stakes ON collector.game_settings;
CREATE TRIGGER game_settings_pool_stakes AFTER UPDATE OF value ON collector.game_settings
  FOR EACH ROW EXECUTE FUNCTION collector.check_pool_stakes();

REVOKE EXECUTE ON FUNCTION collector.apply_effect(text,uuid,jsonb,integer,boolean,integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION collector.begin_ascendancy_action(text,uuid,text,text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION collector.begin_admin_request(text,uuid,text,jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION collector.pay_orbs(text,integer) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION collector.ward_absorb(text,integer,boolean,text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION collector.corrupt_card(text,uuid,integer,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.gambler_spin(text,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.explorer_buy_pack(text,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.explorer_craft(text,uuid,text,integer,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.gambler_state(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.explorer_state(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_ascendancy_content() FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_set_effect_pool(text,uuid,text,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_set_explorer_content(text,uuid,jsonb,jsonb) FROM PUBLIC;

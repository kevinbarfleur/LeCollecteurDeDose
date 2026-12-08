-- The Perandus Gambler's machine takes more than it gives (docs/ASCENDANCES.md): two new losses for
-- the effects of the machine, the rune packs and the recipes, and a harsher starting table.
--   destroy_card: one copy of a card of the player, any card (even the last one) is destroyed.
--   dull_card: a foil card of the player loses its shine.
-- Both strike a card drawn by fate; a card under an Explorer's ward survives, and the ward breaks.

ALTER TABLE collector.effect_pool_entries DROP CONSTRAINT IF EXISTS effect_pool_entries_effect_check;
ALTER TABLE collector.effect_pool_entries ADD CONSTRAINT effect_pool_entries_effect_check CHECK (effect IN ('nothing','orbs','lose_orbs','booster','card','foil_card','duplicate',
  'destroy_duplicate','destroy_card','dull_card','ward','rune','pool'));
ALTER TABLE collector.explorer_recipes DROP CONSTRAINT IF EXISTS explorer_recipes_effect_check;
ALTER TABLE collector.explorer_recipes ADD CONSTRAINT explorer_recipes_effect_check CHECK (effect IN ('nothing','orbs','lose_orbs','booster','card','foil_card','duplicate',
  'destroy_duplicate','destroy_card','dull_card','ward','rune','pool'));

CREATE OR REPLACE FUNCTION collector.effect_problem(p_effect text, p_amount integer, p_params jsonb)
RETURNS text LANGUAGE plpgsql STABLE SET search_path = pg_catalog, collector, pg_temp AS $$
BEGIN
  IF p_effect IS NULL OR p_effect NOT IN ('nothing','orbs','lose_orbs','booster','card','foil_card','duplicate',
      'destroy_duplicate','destroy_card','dull_card','ward','rune','pool') THEN RETURN 'unknown effect'; END IF;
  IF p_amount IS NULL OR p_amount NOT BETWEEN 1 AND 1000 THEN RETURN 'amount out of bounds'; END IF;
  IF p_params IS NULL OR jsonb_typeof(p_params)<>'object' THEN RETURN 'params must be an object'; END IF;
  IF p_effect='booster' AND p_amount > 10 THEN RETURN 'at most 10 boosters'; END IF;
  IF p_effect='card' THEN
    IF p_amount > 10 THEN RETURN 'at most 10 cards'; END IF;
    IF p_params ? 'tier' AND (jsonb_typeof(p_params->'tier')<>'string' OR p_params->>'tier' NOT IN ('T0','T1','T2','T3')) THEN
      RETURN 'tier must be T0, T1, T2 or T3'; END IF;
    IF p_params ? 'foil' AND jsonb_typeof(p_params->'foil')<>'boolean' THEN RETURN 'foil must be true or false'; END IF;
  END IF;
  IF p_effect IN ('foil_card','duplicate','destroy_duplicate','destroy_card','dull_card','ward') AND p_amount<>1 THEN RETURN 'amount must be 1'; END IF;
  IF p_effect='rune' AND NOT EXISTS (SELECT 1 FROM collector.explorer_runes WHERE id=p_params->>'rune' AND enabled) THEN
    RETURN 'unknown rune'; END IF;
  IF p_effect='pool' AND NOT EXISTS (SELECT 1 FROM collector.effect_pools WHERE id=p_params->>'pool') THEN
    RETURN 'unknown pool'; END IF;
  RETURN NULL;
END;
$$;

-- apply_effect, as in 015 with the two new losses and the ward that may stop them.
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

  -- Card effects: foil_card, duplicate, destroy_duplicate, destroy_card, dull_card, ward. The
  -- losses always strike a card drawn by fate, never one the player chose.
  IF target_uid IS NOT NULL AND kind NOT IN ('destroy_duplicate','destroy_card','dull_card') THEN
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
        AND (kind<>'dull_card' OR i.foil)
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
  -- A card under an Explorer's ward survives what would destroy it or dull it: the ward breaks.
  IF kind IN ('destroy_card','dull_card') AND collector.ward_absorb(p_player, target_uid, target_foil, 'effect:' || p_request) IS NOT NULL THEN
    RETURN result || jsonb_build_object('uid',target_uid,'foil',target_foil,'warded',true);
  END IF;
  SELECT * INTO outcome FROM collector.apply_outcome(p_player, target_uid, target_foil,
    CASE kind WHEN 'foil_card' THEN 'foil' WHEN 'duplicate' THEN 'duplicate' WHEN 'dull_card' THEN 'lose_foil' ELSE 'destroyed' END, current_set);
  RETURN result || jsonb_build_object('uid',target_uid,'foil',target_foil,'outcome',outcome.applied_outcome);
END;
$$;

-- The machine's table, harsher: almost half the spins give nothing or take something. Its average
-- gain stays well under the stake. Laid once over the first table, before any season was played.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM collector.content_seeds WHERE name='gambler_v2') THEN RETURN; END IF;
  DELETE FROM collector.effect_pool_entries WHERE pool_id='gambler';
  INSERT INTO collector.effect_pool_entries(pool_id,id,position,label,line,weight,effect,amount,params,value_orbs) VALUES
    ('gambler','nothing',10,'Rien','La machine tousse, puis se tait.',18,'nothing',1,'{}',0),
    ('gambler','orbs_2',20,'2 orbes','',12,'orbs',2,'{}',0),
    ('gambler','orbs_5',30,'5 orbes : mise rendue','',14,'orbs',5,'{}',0),
    ('gambler','orbs_10',40,'10 orbes','',7,'orbs',10,'{}',0),
    ('gambler','jackpot',50,'Gros lot : 25 orbes','Perandus paie. Pour une fois.',2,'orbs',25,'{}',0),
    ('gambler','booster',60,'Un booster','',6,'booster',1,'{}',3),
    ('gambler','card',70,'Une carte au hasard','',6,'card',1,'{}',2),
    ('gambler','foil',80,'Une de tes cartes devient foil','',4,'foil_card',1,'{}',6),
    ('gambler','lose_3',90,'3 orbes perdues en plus','La maison gagne toujours.',9,'lose_orbs',3,'{}',0),
    ('gambler','lose_8',100,'8 orbes perdues en plus','Perandus compte. Toi, tu pleures.',4,'lose_orbs',8,'{}',0),
    ('gambler','dull',110,'Une de tes foils perd son éclat','L’éclat, ça se rembourse en nature.',5,'dull_card',1,'{}',-4),
    ('gambler','burn_duplicate',120,'Un doublon détruit','Tu en avais deux. Tu en as un.',7,'destroy_duplicate',1,'{}',-2),
    ('gambler','burn_card',130,'Une de tes cartes détruite','La machine a faim. Elle mange ce qu’elle trouve.',6,'destroy_card',1,'{}',-4);
  INSERT INTO collector.content_seeds(name) VALUES ('gambler_v2');
END;
$$;

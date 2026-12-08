-- Every number of the game lives here, tunable from the admin without a migration.
-- SQL functions read a setting inside their own transaction: a change applies to what comes
-- next and never to what was already recorded.

CREATE TABLE IF NOT EXISTS collector.game_settings (
  key text PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$'),
  section text NOT NULL CHECK (section ~ '^[a-z_]{1,40}$'),
  position integer NOT NULL,
  label text NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
  help text NOT NULL DEFAULT '' CHECK (length(help) <= 240),
  unit text NOT NULL CHECK (unit IN ('percent','orbs','points','hours','minutes','days','count')),
  -- The values of one group are shares of the same roll: they always total 100.
  total_group text CHECK (total_group ~ '^[a-z][a-z0-9_.]{1,60}$'),
  value numeric NOT NULL,
  default_value numeric NOT NULL,
  minimum numeric NOT NULL,
  maximum numeric NOT NULL,
  updated_at timestamptz,
  updated_by text,
  CHECK (minimum <= default_value AND default_value <= maximum),
  CHECK (minimum <= value AND value <= maximum)
);

INSERT INTO collector.game_settings AS s (key,section,position,label,help,unit,total_group,value,default_value,minimum,maximum)
SELECT key,section,position,label,help,unit,total_group,default_value,default_value,minimum,maximum FROM (VALUES
  ('altar.normal.nothing','altar',10,'Carte normale · rien','La carte reste telle quelle.','percent','altar.normal',40,0,100),
  ('altar.normal.foil','altar',11,'Carte normale · devient foil','','percent','altar.normal',20,0,100),
  ('altar.normal.destroyed','altar',12,'Carte normale · détruite','','percent','altar.normal',15,0,100),
  ('altar.normal.transform','altar',13,'Carte normale · transformée','Remplacée par une autre carte du set actif ou d''un set partagé.','percent','altar.normal',15,0,100),
  ('altar.normal.duplicate','altar',14,'Carte normale · dupliquée','','percent','altar.normal',10,0,100),
  ('altar.foil.synthesised','altar',20,'Carte foil · synthétisée','','percent','altar.foil',10,0,100),
  ('altar.foil.lose_foil','altar',21,'Carte foil · perd sa brillance','','percent','altar.foil',50,0,100),
  ('altar.foil.destroyed','altar',22,'Carte foil · détruite','','percent','altar.foil',40,0,100),
  ('altar.atlas.bonus','altar',30,'Atlas Influence · bonus foil','Points retirés à « Rien » et ajoutés à « Devient foil » pour la prochaine Vaal sur une carte normale.','percent',NULL,10,0,100)
) AS seed(key,section,position,label,help,unit,total_group,default_value,minimum,maximum)
ON CONFLICT (key) DO UPDATE SET section=EXCLUDED.section, position=EXCLUDED.position, label=EXCLUDED.label,
  help=EXCLUDED.help, unit=EXCLUDED.unit, total_group=EXCLUDED.total_group, default_value=EXCLUDED.default_value,
  minimum=EXCLUDED.minimum, maximum=EXCLUDED.maximum,
  value=LEAST(GREATEST(s.value,EXCLUDED.minimum),EXCLUDED.maximum);

CREATE OR REPLACE FUNCTION collector.setting(p_key text)
RETURNS numeric LANGUAGE plpgsql STABLE
SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  found_value numeric;
BEGIN
  SELECT value INTO found_value FROM collector.game_settings WHERE key=p_key;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown game setting %', p_key USING ERRCODE='22023'; END IF;
  RETURN found_value;
END;
$$;

-- The Altar odds now come from the settings. With the default values, the same random number
-- gives exactly the same outcome as before.
CREATE OR REPLACE FUNCTION collector.roll_outcome(p_foil boolean, p_atlas boolean)
RETURNS text LANGUAGE plpgsql VOLATILE
SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  roll double precision := random();
  odds jsonb;
  bonus numeric;
BEGIN
  IF p_foil IS NULL OR p_atlas IS NULL THEN
    RAISE EXCEPTION 'Invalid roll' USING ERRCODE='22023';
  END IF;
  SELECT jsonb_object_agg(key,value) INTO odds FROM collector.game_settings WHERE key LIKE 'altar.%';
  IF p_foil THEN
    RETURN CASE
      WHEN roll < (odds->>'altar.foil.synthesised')::numeric/100 THEN 'synthesised'
      WHEN roll < ((odds->>'altar.foil.synthesised')::numeric+(odds->>'altar.foil.lose_foil')::numeric)/100 THEN 'lose_foil'
      ELSE 'destroyed' END;
  END IF;
  bonus := CASE WHEN p_atlas THEN LEAST((odds->>'altar.atlas.bonus')::numeric,(odds->>'altar.normal.nothing')::numeric) ELSE 0 END;
  RETURN CASE
    WHEN roll < ((odds->>'altar.normal.nothing')::numeric-bonus)/100 THEN 'nothing'
    WHEN roll < ((odds->>'altar.normal.nothing')::numeric+(odds->>'altar.normal.foil')::numeric)/100 THEN 'foil'
    WHEN roll < ((odds->>'altar.normal.nothing')::numeric+(odds->>'altar.normal.foil')::numeric
      +(odds->>'altar.normal.destroyed')::numeric)/100 THEN 'destroyed'
    WHEN roll < ((odds->>'altar.normal.nothing')::numeric+(odds->>'altar.normal.foil')::numeric
      +(odds->>'altar.normal.destroyed')::numeric+(odds->>'altar.normal.transform')::numeric)/100 THEN 'transform'
    ELSE 'duplicate' END;
END;
$$;

-- Changes several settings at once, so that the shares of a roll can be moved together.
-- p_values: {"altar.normal.nothing": 35, "altar.normal.foil": 25}
CREATE OR REPLACE FUNCTION collector.admin_set_game_settings(p_actor text, p_request uuid, p_values jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  prior collector.admin_audit%ROWTYPE;
  body jsonb := jsonb_build_object('values',p_values);
  changes jsonb := '{}';
  entry record;
  current_row collector.game_settings%ROWTYPE;
  wanted numeric;
  output jsonb;
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' OR p_request IS NULL
      OR jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR p_values='{}'::jsonb THEN
    RAISE EXCEPTION 'Invalid game settings' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('collector:season-admin'));
  SELECT * INTO prior FROM collector.admin_audit WHERE request_id=p_request;
  IF FOUND THEN
    IF (prior.actor,prior.action,prior.payload) IS DISTINCT FROM (p_actor,'game_settings',body) THEN
      RAISE EXCEPTION 'Conflicting admin request' USING ERRCODE='22023';
    END IF;
    RETURN prior.result;
  END IF;

  FOR entry IN SELECT * FROM jsonb_each(p_values) LOOP
    SELECT * INTO current_row FROM collector.game_settings WHERE key=entry.key FOR UPDATE;
    IF NOT FOUND OR jsonb_typeof(entry.value) IS DISTINCT FROM 'number' THEN
      RAISE EXCEPTION 'Invalid game setting %', entry.key USING ERRCODE='22023';
    END IF;
    wanted := (entry.value)::text::numeric;
    IF wanted NOT BETWEEN current_row.minimum AND current_row.maximum OR scale(wanted) > 2 THEN
      RAISE EXCEPTION 'Game setting % out of bounds', entry.key USING ERRCODE='22023';
    END IF;
    IF wanted <> current_row.value THEN
      changes := changes || jsonb_build_object(entry.key, jsonb_build_object('from',current_row.value,'to',wanted));
      UPDATE collector.game_settings SET value=wanted, updated_at=statement_timestamp(), updated_by=p_actor WHERE key=entry.key;
    END IF;
  END LOOP;

  IF EXISTS (SELECT 1 FROM collector.game_settings WHERE total_group IS NOT NULL
      GROUP BY total_group HAVING sum(value) <> 100) THEN
    RAISE EXCEPTION 'The shares of a roll must total 100' USING ERRCODE='22023';
  END IF;
  IF collector.setting('altar.atlas.bonus') > collector.setting('altar.normal.nothing') THEN
    RAISE EXCEPTION 'The Atlas bonus cannot exceed the chance of nothing' USING ERRCODE='22023';
  END IF;

  output := jsonb_build_object('updated', (SELECT count(*) FROM jsonb_object_keys(changes)), 'changes', changes);
  INSERT INTO collector.admin_audit(request_id,actor,action,payload,result)
    VALUES (p_request,p_actor,'game_settings',body,output);
  RETURN output;
END;
$$;

REVOKE EXECUTE ON FUNCTION collector.roll_outcome(boolean,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_set_game_settings(text,uuid,jsonb) FROM PUBLIC;

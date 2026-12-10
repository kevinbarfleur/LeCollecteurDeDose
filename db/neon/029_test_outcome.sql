-- A test may impose the outcome of an Altar roll for the length of its transaction
-- (collector.test_outcome), as the Temple already allowed. Only the build of the end-to-end tests
-- sets it, for the accounts of the tests (server/api/sets/corrupt.post.ts); the deployed site never
-- does. An outcome that does not fit the finish is ignored and the roll stays random.
CREATE OR REPLACE FUNCTION collector.roll_outcome(p_foil boolean, p_atlas boolean)
RETURNS text LANGUAGE plpgsql VOLATILE
SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  roll double precision := random();
  odds jsonb;
  bonus numeric;
  forced text := nullif(current_setting('collector.test_outcome', true), '');
BEGIN
  IF p_foil IS NULL OR p_atlas IS NULL THEN
    RAISE EXCEPTION 'Invalid roll' USING ERRCODE='22023';
  END IF;
  IF forced = ANY (CASE WHEN p_foil THEN ARRAY['synthesised','lose_foil','destroyed']
      ELSE ARRAY['nothing','foil','destroyed','transform','duplicate'] END) THEN
    RETURN forced;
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
REVOKE EXECUTE ON FUNCTION collector.roll_outcome(boolean,boolean) FROM PUBLIC;

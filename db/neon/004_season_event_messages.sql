CREATE TABLE IF NOT EXISTS collector.admin_event_messages (
  scenario text NOT NULL CHECK (scenario ~ '^[a-z_]{1,80}$'),
  slot text NOT NULL CHECK (slot ~ '^[a-z_]{1,40}$'),
  variants text[] NOT NULL CHECK (cardinality(variants) BETWEEN 1 AND 8),
  PRIMARY KEY (scenario,slot)
);

CREATE OR REPLACE FUNCTION collector.admin_set_event_messages(
  p_actor text, p_request uuid, p_scenario text, p_slot text, p_variants text[]
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  prior collector.admin_audit%ROWTYPE;
  body jsonb := jsonb_build_object('scenario',p_scenario,'slot',p_slot,'variants',p_variants);
  output jsonb := jsonb_build_object('updated',true);
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' OR p_request IS NULL
      OR p_scenario IS NULL OR p_scenario !~ '^[a-z_]{1,80}$' OR p_slot IS NULL OR p_slot !~ '^[a-z_]{1,40}$'
      OR p_variants IS NULL OR cardinality(p_variants)>8
      OR EXISTS(SELECT 1 FROM unnest(p_variants) AS v
        WHERE v IS NULL OR length(btrim(v)) NOT BETWEEN 1 AND 260 OR v ~ '[[:cntrl:]]') THEN
    RAISE EXCEPTION 'Invalid event announcement' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('collector:season-admin'));
  SELECT * INTO prior FROM collector.admin_audit WHERE request_id=p_request;
  IF FOUND THEN
    IF (prior.actor,prior.action,prior.payload) IS DISTINCT FROM (p_actor,'event_messages',body) THEN
      RAISE EXCEPTION 'Conflicting admin request' USING ERRCODE='22023';
    END IF;
    RETURN prior.result;
  END IF;
  IF cardinality(p_variants)=0 THEN
    DELETE FROM collector.admin_event_messages WHERE scenario=p_scenario AND slot=p_slot;
  ELSE
    INSERT INTO collector.admin_event_messages(scenario,slot,variants) VALUES(p_scenario,p_slot,p_variants)
      ON CONFLICT(scenario,slot) DO UPDATE SET variants=EXCLUDED.variants;
  END IF;
  INSERT INTO collector.admin_audit(request_id,actor,action,payload,result)
    VALUES(p_request,p_actor,'event_messages',body,output);
  RETURN output;
END
$$;
REVOKE ALL ON FUNCTION collector.admin_set_event_messages(text,uuid,text,text,text[]) FROM PUBLIC;

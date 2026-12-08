-- The lines of the ascendancies, editable from the admin (task-026): the ancestors of the Karui
-- when a shield holds, the runes of the Explorer when a ward holds. The Temple's announcements
-- use the table of the event messages (scenario 'temple'); see twitch-bot/season-temple.mjs.

-- Replaces every line of one kind. At least one line always remains: the bot must have something
-- to say. Audited like every admin action, and safe to replay with the same request.
CREATE OR REPLACE FUNCTION collector.admin_set_ascendancy_lines(p_actor text, p_request uuid, p_kind text, p_lines text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  prior collector.admin_audit%ROWTYPE;
  body jsonb := jsonb_build_object('kind',p_kind,'lines',p_lines);
  output jsonb := jsonb_build_object('updated',true);
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]+$' OR p_request IS NULL
      OR p_kind IS NULL OR p_kind NOT IN ('karui_shield','explorer_ward')
      OR p_lines IS NULL OR cardinality(p_lines) NOT BETWEEN 1 AND 12
      OR (SELECT count(DISTINCT v) FROM unnest(p_lines) AS v) <> cardinality(p_lines)
      OR EXISTS(SELECT 1 FROM unnest(p_lines) AS v
        WHERE v IS NULL OR length(btrim(v)) NOT BETWEEN 1 AND 260 OR v ~ '[[:cntrl:]]') THEN
    RAISE EXCEPTION 'Invalid ascendancy lines' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('collector:season-admin'));
  SELECT * INTO prior FROM collector.admin_audit WHERE request_id=p_request;
  IF FOUND THEN
    IF (prior.actor,prior.action,prior.payload) IS DISTINCT FROM (p_actor,'ascendancy_lines',body) THEN
      RAISE EXCEPTION 'Conflicting admin request' USING ERRCODE='22023';
    END IF;
    RETURN prior.result;
  END IF;
  DELETE FROM collector.ascendancy_lines WHERE kind=p_kind;
  INSERT INTO collector.ascendancy_lines(kind,line) SELECT p_kind, btrim(v) FROM unnest(p_lines) AS v;
  INSERT INTO collector.admin_audit(request_id,actor,action,payload,result)
    VALUES(p_request,p_actor,'ascendancy_lines',body,output);
  RETURN output;
END
$$;
REVOKE ALL ON FUNCTION collector.admin_set_ascendancy_lines(text,uuid,text,text[]) FROM PUBLIC;

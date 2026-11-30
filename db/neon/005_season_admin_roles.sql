CREATE TABLE IF NOT EXISTS collector.season_admin_accounts (
  twitch_id text PRIMARY KEY CHECK (twitch_id ~ '^[0-9]{1,25}$'),
  login text,
  granted_at timestamptz,
  note text NOT NULL DEFAULT '' CHECK (length(note) <= 120)
);

CREATE OR REPLACE FUNCTION collector.record_season_twitch_account(p_id text, p_login text)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  INSERT INTO collector.season_admin_accounts (twitch_id, login)
  VALUES (p_id, CASE WHEN p_login ~ '^[a-z0-9_]{1,25}$' THEN p_login END)
  ON CONFLICT (twitch_id) DO UPDATE SET login=EXCLUDED.login
  WHERE EXCLUDED.login IS NOT NULL AND season_admin_accounts.login IS DISTINCT FROM EXCLUDED.login
$$;

CREATE OR REPLACE FUNCTION collector.admin_set_role(
  p_actor text, p_request uuid, p_target text, p_change text, p_note text, p_protected text[]
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
DECLARE
  prior collector.admin_audit%ROWTYPE;
  target_login text;
  previous_grant timestamptz;
  body jsonb := jsonb_build_object('twitchId',p_target,'change',p_change,'note',p_note);
  output jsonb := jsonb_build_object('updated',true);
BEGIN
  IF p_actor IS NULL OR p_actor !~ '^[0-9]{1,25}$' OR p_request IS NULL
      OR p_target IS NULL OR p_target !~ '^[0-9]{1,25}$'
      OR p_change IS NULL OR p_change NOT IN ('grant','edit','revoke') OR p_note IS NULL OR length(p_note)>120 OR p_note ~ '[[:cntrl:]]'
      OR p_protected IS NULL THEN
    RAISE EXCEPTION 'Invalid admin role request' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('collector:season-admin'));
  IF p_actor=p_target OR p_target=ANY(p_protected) OR (
      NOT p_actor=ANY(p_protected) AND NOT EXISTS (
        SELECT 1 FROM collector.season_admin_accounts WHERE twitch_id=p_actor AND granted_at IS NOT NULL
      )) THEN
    RAISE EXCEPTION 'Admin role change denied' USING ERRCODE='42501';
  END IF;
  SELECT * INTO prior FROM collector.admin_audit WHERE request_id=p_request;
  IF FOUND THEN
    IF (prior.actor,prior.action,prior.payload) IS DISTINCT FROM (p_actor,'admin_role',body) THEN
      RAISE EXCEPTION 'Conflicting admin request' USING ERRCODE='22023';
    END IF;
    RETURN prior.result;
  END IF;

  SELECT granted_at INTO previous_grant FROM collector.season_admin_accounts WHERE twitch_id=p_target;
  IF p_change='grant' THEN
    IF previous_grant IS NOT NULL THEN
      RAISE EXCEPTION 'Role already granted' USING ERRCODE='22023';
    END IF;
    IF NOT FOUND THEN
      SELECT login INTO target_login FROM collector.players WHERE twitch_id=p_target;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Unknown Twitch account' USING ERRCODE='P0002';
      END IF;
    END IF;
    INSERT INTO collector.season_admin_accounts (twitch_id, login, granted_at, note)
    VALUES (p_target, target_login, statement_timestamp(), p_note)
    ON CONFLICT (twitch_id) DO UPDATE SET granted_at=EXCLUDED.granted_at, note=EXCLUDED.note;
  ELSIF previous_grant IS NULL THEN
    RAISE EXCEPTION 'Role no longer active' USING ERRCODE='P0002';
  ELSIF p_change='edit' THEN
    UPDATE collector.season_admin_accounts SET note=p_note WHERE twitch_id=p_target;
  ELSE
    UPDATE collector.season_admin_accounts SET granted_at=NULL,note='' WHERE twitch_id=p_target;
  END IF;

  INSERT INTO collector.admin_audit(request_id,actor,action,payload,result)
    VALUES(p_request,p_actor,'admin_role',body,output);
  RETURN output;
END
$$;
REVOKE ALL ON collector.season_admin_accounts FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.record_season_twitch_account(text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION collector.admin_set_role(text,uuid,text,text,text,text[]) FROM PUBLIC;

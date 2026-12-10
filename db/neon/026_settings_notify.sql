-- The bot reads the live switches (chat commands, automatic events, maintenance) as soon as an
-- admin changes them, instead of at its next 30-second check: any change to the settings row
-- wakes the bot through LISTEN collector_settings.
CREATE OR REPLACE FUNCTION collector.notify_admin_settings() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('collector_settings', 'changed');
  RETURN NULL;
END;
$$;

CREATE OR REPLACE TRIGGER notify_admin_settings AFTER INSERT OR UPDATE ON collector.admin_settings
  FOR EACH STATEMENT EXECUTE FUNCTION collector.notify_admin_settings();

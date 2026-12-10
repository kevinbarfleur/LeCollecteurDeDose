-- The operations log, read in the admin's bot tab (components/admin/bot/journal/SeasonBotJournal.vue):
-- what the bot did (commands, replies, announcements, its connection to Twitch, the events it ran)
-- and what the site did (every game operation, every error), one line each, to debug from facts.
-- The lines of one operation share its request id, so that the admin reads its timeline across the
-- chat, the site and the database. Kept 30 days (collector.ops_log_purge, run by the bot at start).
-- Never a token, a password or a database address in a message or a context.
CREATE TABLE IF NOT EXISTS collector.ops_log (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT clock_timestamp(),
  origin text NOT NULL CHECK (origin IN ('bot','site')),
  level text NOT NULL CHECK (level IN ('info','warn','error')),
  source text NOT NULL CHECK (source ~ '^[a-z_]{1,24}$'),
  actor text CHECK (char_length(actor) <= 40),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 500),
  duration_ms integer CHECK (duration_ms >= 0),
  request_id text CHECK (char_length(request_id) <= 80),
  signature text CHECK (char_length(signature) <= 120),
  context jsonb CHECK (context IS NULL OR pg_column_size(context) <= 8192)
);
CREATE INDEX IF NOT EXISTS ops_log_at ON collector.ops_log (at DESC);
CREATE INDEX IF NOT EXISTS ops_log_request ON collector.ops_log (request_id) WHERE request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ops_log_alerts ON collector.ops_log (at DESC) WHERE level <> 'info';

-- What the bot reports of itself at each check (twitch-bot/season-admin-runtime.mjs): the version of
-- the desktop app it ships in, since when it is connected, the database notifications it listens to,
-- and how many messages it sent in the last 30 seconds (Twitch limits the rate).
ALTER TABLE collector.admin_bot_status
  ADD COLUMN IF NOT EXISTS version text,
  ADD COLUMN IF NOT EXISTS connected_since timestamptz,
  ADD COLUMN IF NOT EXISTS listeners jsonb,
  ADD COLUMN IF NOT EXISTS messages_30s integer;

CREATE OR REPLACE FUNCTION collector.ops_log_purge() RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, collector, pg_temp AS $$
  WITH gone AS (DELETE FROM collector.ops_log WHERE at < now() - interval '30 days' RETURNING 1)
  SELECT count(*)::integer FROM gone
$$;
REVOKE ALL ON FUNCTION collector.ops_log_purge() FROM PUBLIC;
